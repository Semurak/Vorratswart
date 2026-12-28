import { randomInt } from 'node:crypto';
import {
  ERROR_CODES,
  buildContainerUrl,
  generateOwnCode,
  isValidCodeValue,
  parseNfcSerial,
  parseScannedText,
  type CodeInputSchema,
  type Container,
  type ContainerCode,
  type ContainerQuerySchema,
  type CreateContainerSchema,
  type DeleteResult,
  type ParsedCode,
  type ResolveCodeResult,
  type ResolveCodeSchema,
  type UpdateContainerSchema,
} from '@vorratswart/shared/contracts';
import type { z } from 'zod';
import type { Db, Executor } from '../../core/db/database.js';
import type { ContainerCodeRow, ContainerRow } from '../../core/db/schema.js';
import {
  ConflictError,
  NotFoundError,
  ValidationError,
  isDuplicateKeyError,
} from '../../core/errors.js';
import { parseJson } from '../../core/json.js';
import { stripUndefined } from '../../core/object.js';
import { LocationsRepository } from '../locations/locations.repository.js';
import { StockRepository } from '../stock/stock.repository.js';
import type { StockService } from '../stock/stock.service.js';
import { ContainersRepository } from './containers.repository.js';

type CodeInput = z.output<typeof CodeInputSchema>;

const OWN_CODE_ATTEMPTS = 5;

export interface ContainersServiceOptions {
  publicBaseUrl: string;
}

/** Containers and their identifiers (Zwilling QR, own labels, NFC tags). */
export class ContainersService {
  constructor(
    private readonly db: Db,
    private readonly stock: StockService,
    private readonly options: ContainersServiceOptions,
  ) {}

  async list(query: z.output<typeof ContainerQuerySchema>): Promise<Container[]> {
    const rows = await new ContainersRepository(this.db).list(query);
    const containers = await this.toContainers(this.db, rows);
    if (query.occupied === undefined) return containers;
    return containers.filter((c) => (c.activeEntry !== null) === query.occupied);
  }

  /** Archived containers count as deleted; only their booking history remains. */
  async get(id: number, db: Executor = this.db): Promise<Container> {
    const row = await new ContainersRepository(db).findById(id);
    if (!row || row.cont_is_archived) throw new NotFoundError('Container', id);
    return (await this.toContainers(db, [row]))[0]!;
  }

  async getByOwnCode(code: string): Promise<Container> {
    const owner = await new ContainersRepository(this.db).findCode('vorratswart', code.toUpperCase());
    if (!owner) throw new NotFoundError('Container with code', code);
    return this.get(owner.ccod_cont_id);
  }

  async create(input: z.output<typeof CreateContainerSchema>): Promise<Container> {
    const id = await this.db.transaction().execute(async (trx) => {
      const repo = new ContainersRepository(trx);
      if (input.defaultLocationId) await this.requireLocation(trx, input.defaultLocationId);

      const containerId = await repo.insert({
        name: input.name,
        size: input.size ?? null,
        defaultLocationId: input.defaultLocationId ?? null,
        note: input.note ?? null,
      });
      await this.insertOwnCode(repo, containerId);
      for (const code of input.codes) await this.insertCode(repo, containerId, code);
      return containerId;
    });
    return this.get(id);
  }

  async update(id: number, input: z.output<typeof UpdateContainerSchema>): Promise<Container> {
    await this.get(id);
    if (input.defaultLocationId) await this.requireLocation(this.db, input.defaultLocationId);
    await new ContainersRepository(this.db).update(
      id,
      stripUndefined({
        cont_name: input.name,
        cont_size: input.size,
        cont_default_loca_id: input.defaultLocationId,
        cont_note: input.note,
      }),
    );
    return this.get(id);
  }

  /**
   * Deletes an empty container. If it was ever filled it is archived instead, because closed
   * entries refer to it. Either way its codes become free for another container.
   */
  async delete(id: number): Promise<DeleteResult> {
    return this.db.transaction().execute(async (trx) => {
      const repo = new ContainersRepository(trx);
      const container = await repo.lockById(id);
      if (!container || container.cont_is_archived) throw new NotFoundError('Container', id);

      const usage = await new StockRepository(trx).usage({ containerId: id });
      if (usage.active > 0) {
        throw new ConflictError(`Container ${id} is not empty`, ERROR_CODES.containerOccupied);
      }
      if (usage.total === 0) {
        await repo.delete(id);
        return { result: 'deleted' };
      }
      await repo.deleteCodesOf(id);
      await repo.update(id, { cont_is_archived: true });
      return { result: 'archived' };
    });
  }

  async addCode(id: number, input: CodeInput): Promise<Container> {
    await this.db.transaction().execute(async (trx) => {
      const repo = new ContainersRepository(trx);
      const container = await repo.lockById(id);
      if (!container || container.cont_is_archived) throw new NotFoundError('Container', id);
      await this.insertCode(repo, id, input);
    });
    return this.get(id);
  }

  async removeCode(id: number, codeId: number): Promise<Container> {
    const repo = new ContainersRepository(this.db);
    const code = await repo.findCodeById(id, codeId);
    if (!code) throw new NotFoundError('Container code', codeId);
    if (code.ccod_type === 'vorratswart') {
      throw new ValidationError('The own container code cannot be removed');
    }
    await repo.deleteCode(codeId);
    return this.get(id);
  }

  /**
   * Finds the container for a scan. An NFC tag may deliver a URL record and a serial number;
   * a match on any of them wins.
   */
  async resolve(input: z.output<typeof ResolveCodeSchema>): Promise<ResolveCodeResult> {
    const parsed: ParsedCode[] = [];
    if (input.text) {
      const code = parseScannedText(input.text);
      if (code) parsed.push(code);
    }
    if (input.nfcSerial) {
      const code = parseNfcSerial(input.nfcSerial);
      if (code) parsed.push(code);
    }
    if (parsed.length === 0) return { status: 'unrecognized' };

    const repo = new ContainersRepository(this.db);
    for (const code of parsed) {
      const owner = await repo.findCode(code.type, code.value);
      if (owner) return { status: 'found', container: await this.get(owner.ccod_cont_id) };
    }
    return { status: 'unknown', codes: parsed };
  }

  private async insertOwnCode(repo: ContainersRepository, containerId: number): Promise<void> {
    for (let attempt = 1; attempt <= OWN_CODE_ATTEMPTS; attempt++) {
      try {
        await repo.insertCode({
          containerId,
          type: 'vorratswart',
          value: generateOwnCode(randomInt),
          meta: {},
        });
        return;
      } catch (error) {
        if (!isDuplicateKeyError(error) || attempt === OWN_CODE_ATTEMPTS) throw error;
      }
    }
  }

  private async insertCode(
    repo: ContainersRepository,
    containerId: number,
    code: CodeInput,
  ): Promise<void> {
    if (code.type === 'vorratswart') {
      throw new ValidationError('Own container codes are generated by the server');
    }
    const value = code.type === 'nfc_uid' ? (parseNfcSerial(code.value)?.value ?? '') : code.value.toUpperCase();
    if (!isValidCodeValue(code.type, value)) {
      throw new ValidationError(`Invalid ${code.type} code: ${code.value}`);
    }
    try {
      await repo.insertCode({ containerId, type: code.type, value, meta: code.meta });
    } catch (error) {
      if (!isDuplicateKeyError(error)) throw error;
      const owner = await repo.findCode(code.type, value);
      throw new ConflictError(
        `Code ${value} already belongs to container ${owner?.ccod_cont_id ?? '?'}`,
        ERROR_CODES.codeTaken,
        { containerId: owner?.ccod_cont_id },
      );
    }
  }

  private async requireLocation(db: Executor, id: number): Promise<void> {
    if (!(await new LocationsRepository(db).findById(id))) throw new NotFoundError('Location', id);
  }

  private async toContainers(db: Executor, rows: ContainerRow[]): Promise<Container[]> {
    const ids = rows.map((r) => r.cont_id);
    const [codes, active] = await Promise.all([
      new ContainersRepository(db).codesFor(ids),
      this.stock.activeByContainer(ids, db),
    ]);
    const codesByContainer = Map.groupBy(codes, (c) => c.ccod_cont_id);

    return rows.map((row) => {
      const own = codesByContainer.get(row.cont_id) ?? [];
      const ownCode = own.find((c) => c.ccod_type === 'vorratswart')?.ccod_value ?? '';
      return {
        id: row.cont_id,
        name: row.cont_name,
        size: row.cont_size,
        defaultLocationId: row.cont_default_loca_id,
        note: row.cont_note,
        isArchived: row.cont_is_archived,
        ownCode,
        tagUrl: ownCode ? buildContainerUrl(this.options.publicBaseUrl, ownCode) : '',
        codes: own.map(toContainerCode),
        activeEntry: active.get(row.cont_id) ?? null,
      };
    });
  }
}

function toContainerCode(row: ContainerCodeRow): ContainerCode {
  return {
    id: row.ccod_id,
    type: row.ccod_type,
    value: row.ccod_value,
    meta: parseJson<Record<string, string>>(row.ccod_meta, {}),
  };
}
