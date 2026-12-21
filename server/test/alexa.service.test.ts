import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { SyncStatus } from '@vorratswart/shared/contracts';
import { fixedClock } from '../src/core/clock.js';
import { AppError } from '../src/core/errors.js';
import { silentLogger } from '../src/core/logger.js';
import type { IntegrationAlert } from '../src/core/notifier.js';
import { AlexaService } from '../src/integrations/alexa/alexa.service.js';
import type { SettingsService } from '../src/modules/settings/settings.service.js';
import type { ShoppingService } from '../src/modules/shopping/shopping.service.js';
import { FakeAlexaGateway } from './fake-alexa.js';
import { TEST_NOW } from './helpers.js';
import { MemorySettings } from './memory-settings.js';

describe('AlexaService', () => {
  let gateway: FakeAlexaGateway;
  let settings: MemorySettings;
  let syncs: { id: number; status: SyncStatus; error: string | null }[];
  let alerts: IntegrationAlert[];

  const create = (loginAvailable = true) =>
    new AlexaService(
      gateway,
      settings as unknown as SettingsService,
      {
        markSync: async (id: number, status: SyncStatus, error: string | null = null) => {
          syncs.push({ id, status, error });
        },
      } as unknown as ShoppingService,
      fixedClock(TEST_NOW),
      silentLogger,
      { loginAvailable, amazonPage: 'amazon.de' },
      { alert: async (alert) => void alerts.push(alert) },
    );

  beforeEach(() => {
    gateway = new FakeAlexaGateway();
    settings = new MemorySettings();
    syncs = [];
    alerts = [];
  });

  it('alerts when a stored session stops working, but not for a failed login', async () => {
    await settings.set('alexa.session', { localCookie: 'expired' }, { secret: true });
    gateway.failConnect = true;
    const alexa = create();
    await alexa.start();
    await vi.waitFor(() => expect(alexa.status().state).toBe('error'));
    expect(alerts).toEqual([{ source: 'alexa', reason: 'Session rejected' }]);

    await alexa.connect();
    await vi.waitFor(() => expect(alexa.status().state).toBe('error'));
    expect(alerts).toHaveLength(1);
  });

  it('is unavailable without a configured login proxy', async () => {
    const alexa = create(false);
    expect(alexa.status().state).toBe('unavailable');
    await expect(alexa.connect()).rejects.toBeInstanceOf(AppError);
  });

  it('waits for the Amazon login, then stores the session encrypted', async () => {
    gateway.autoLogin = false;
    const alexa = create();

    const status = await alexa.connect();
    expect(status).toMatchObject({ state: 'awaiting_login', loginUrl: 'http://192.168.1.10:3456/' });

    gateway.completeLogin();
    await vi.waitFor(() => expect(alexa.status().state).toBe('connected'));
    expect(settings.values.get('alexa.session')).toMatchObject({ secret: true });
    expect(alexa.status().connectedAt).toBe(TEST_NOW.toISOString());
  });

  it('reconnects with a stored session on start', async () => {
    await settings.set('alexa.session', { localCookie: 'stored' }, { secret: true });
    const alexa = create();
    await alexa.start();
    await vi.waitFor(() => expect(alexa.status().state).toBe('connected'));
  });

  it('skips items while not connected', async () => {
    const alexa = create();
    await alexa.handleItemAdded({ itemId: 1, name: 'Milch' });
    expect(syncs).toEqual([{ id: 1, status: 'skipped', error: 'Alexa not connected' }]);
    expect(gateway.items).toEqual([]);
  });

  it('syncs items and reports failures for a retry', async () => {
    const alexa = create();
    await alexa.connect();
    await vi.waitFor(() => expect(alexa.status().state).toBe('connected'));

    await alexa.handleItemAdded({ itemId: 1, name: 'Milch' });
    gateway.failNext = true;
    await expect(alexa.handleItemAdded({ itemId: 2, name: 'Reis' })).rejects.toThrow('Amazon unavailable');

    expect(gateway.items).toEqual(['Milch']);
    expect(syncs).toEqual([
      { id: 1, status: 'synced', error: null },
      { id: 2, status: 'failed', error: 'Amazon unavailable' },
    ]);
  });

  it('forgets the session on disconnect', async () => {
    const alexa = create();
    await alexa.connect();
    await vi.waitFor(() => expect(alexa.status().state).toBe('connected'));
    await alexa.disconnect();
    expect(alexa.status().state).toBe('disconnected');
    expect(settings.values.has('alexa.session')).toBe(false);
  });
});
