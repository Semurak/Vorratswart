/**
 * Recognition of scanned container codes.
 *
 * Supported sources:
 * - Zwilling Fresh & Save QR: zwilling://zwillingapp/food-storage/in/?tc=12ML74&s=l&cc=1EC0
 *   `cc` is the container code and therefore the identifier. `tc` and `s` are kept as metadata.
 * - Vorratswart URL on own QR labels and NFC tags: https://<host>/c/<CODE>
 * - Serial number of an NFC tag (for unwritten tags)
 *
 * To add a code type: extend CODE_TYPES and register a parser in PARSERS.
 */
export const CODE_TYPES = ['zwilling', 'vorratswart', 'nfc_uid'] as const;
export type CodeType = (typeof CODE_TYPES)[number];

/** UI labels (German). */
export const CODE_TYPE_LABELS: Readonly<Record<CodeType, string>> = {
  zwilling: 'Zwilling-QR',
  vorratswart: 'Vorratswart-Etikett',
  nfc_uid: 'NFC-Tag',
};

export interface ParsedCode {
  type: CodeType;
  /** Normalized identifier, unique per type. */
  value: string;
  /** Extra data carried by the code, e.g. the size for Zwilling. */
  meta: Record<string, string>;
}

/** Alphabet for own container codes, without easily confused characters like 0/O and 1/I. */
export const CONTAINER_CODE_ALPHABET = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
export const CONTAINER_CODE_LENGTH = 6;
const OWN_CODE = new RegExp(`^[${CONTAINER_CODE_ALPHABET}]{${CONTAINER_CODE_LENGTH}}$`);

export function isValidOwnCode(value: string): boolean {
  return OWN_CODE.test(value);
}

/** Generates an own container code. `randomInt(max)` returns an integer in [0, max). */
export function generateOwnCode(randomInt: (max: number) => number): string {
  let code = '';
  for (let i = 0; i < CONTAINER_CODE_LENGTH; i++) {
    code += CONTAINER_CODE_ALPHABET[randomInt(CONTAINER_CODE_ALPHABET.length)];
  }
  return code;
}

/** URL written to NFC tags and own QR labels. */
export function buildContainerUrl(publicBaseUrl: string, ownCode: string): string {
  return `${publicBaseUrl.replace(/\/+$/, '')}/c/${ownCode}`;
}

function readQuery(input: string): Map<string, string> {
  const params = new Map<string, string>();
  const query = input.split('?')[1]?.split('#')[0] ?? '';
  for (const part of query.split('&')) {
    if (!part) continue;
    const [rawKey, rawValue = ''] = part.split('=');
    if (!rawKey) continue;
    try {
      params.set(decodeURIComponent(rawKey).toLowerCase(), decodeURIComponent(rawValue));
    } catch {
      // Ignore malformed percent-encoding
    }
  }
  return params;
}

function parseZwilling(input: string): ParsedCode | null {
  if (!/^zwilling:\/\//i.test(input)) return null;
  const params = readQuery(input);
  const cc = params.get('cc')?.trim().toUpperCase();
  if (!cc || !/^[A-Z0-9]{1,32}$/.test(cc)) return null;
  const meta: Record<string, string> = {};
  for (const key of ['tc', 's']) {
    const value = params.get(key);
    if (value) meta[key] = value;
  }
  return { type: 'zwilling', value: cc, meta };
}

const OWN_URL = /^https?:\/\/[^/?#]+(?:\/[^?#]*)?\/c\/([A-Za-z0-9]+)\/?(?:[?#].*)?$/;

function parseVorratswartUrl(input: string): ParsedCode | null {
  const match = OWN_URL.exec(input);
  const code = match?.[1]?.toUpperCase();
  if (!code || !isValidOwnCode(code)) return null;
  return { type: 'vorratswart', value: code, meta: {} };
}

const PARSERS: ReadonlyArray<(input: string) => ParsedCode | null> = [
  parseZwilling,
  parseVorratswartUrl,
];

/** Parses the text of a QR code or NFC URL record. Returns null if it is not recognized. */
export function parseScannedText(text: string): ParsedCode | null {
  const input = text.trim();
  if (!input) return null;
  for (const parse of PARSERS) {
    const result = parse(input);
    if (result) return result;
  }
  return null;
}

/** Normalizes an NFC serial number like "04:a2:3f" to "04A23F". */
export function normalizeNfcSerial(serial: string): string | null {
  const hex = serial.replace(/[^0-9a-f]/gi, '').toUpperCase();
  return hex.length >= 8 && hex.length <= 32 && hex.length % 2 === 0 ? hex : null;
}

export function parseNfcSerial(serial: string): ParsedCode | null {
  const value = normalizeNfcSerial(serial);
  return value ? { type: 'nfc_uid', value, meta: {} } : null;
}

/** Checks that a value matches its type. The server uses this to validate client input. */
export function isValidCodeValue(type: CodeType, value: string): boolean {
  switch (type) {
    case 'zwilling':
      return /^[A-Z0-9]{1,32}$/.test(value);
    case 'vorratswart':
      return isValidOwnCode(value);
    case 'nfc_uid':
      return normalizeNfcSerial(value) === value;
  }
}
