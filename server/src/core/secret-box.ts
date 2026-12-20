import { createCipheriv, createDecipheriv, randomBytes, scryptSync } from 'node:crypto';

const VERSION = 'v1';
const ALGORITHM = 'aes-256-gcm';

/**
 * Encrypts secrets at rest (e.g. the Amazon session) with a key derived from APP_SECRET.
 * Format: v1.<iv>.<auth tag>.<ciphertext>, each part base64url.
 * Changing APP_SECRET makes stored secrets unreadable; the user then has to sign in again.
 */
export class SecretBox {
  private readonly key: Buffer;

  constructor(appSecret: string) {
    this.key = scryptSync(appSecret, 'vorratswart:secret-box', 32);
  }

  encrypt(plaintext: string): string {
    const iv = randomBytes(12);
    const cipher = createCipheriv(ALGORITHM, this.key, iv);
    const data = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
    return [VERSION, iv, cipher.getAuthTag(), data].map(encode).join('.');
  }

  decrypt(envelope: string): string {
    const [version, iv, tag, data] = envelope.split('.');
    if (version !== VERSION || !iv || !tag || data === undefined) {
      throw new Error('Unsupported secret format');
    }
    const decipher = createDecipheriv(ALGORITHM, this.key, Buffer.from(iv, 'base64url'));
    decipher.setAuthTag(Buffer.from(tag, 'base64url'));
    return Buffer.concat([
      decipher.update(Buffer.from(data, 'base64url')),
      decipher.final(),
    ]).toString('utf8');
  }
}

function encode(part: string | Buffer): string {
  return typeof part === 'string' ? part : part.toString('base64url');
}
