import { describe, expect, it } from 'vitest';
import { SecretBox } from '../src/core/secret-box.js';

describe('SecretBox', () => {
  const box = new SecretBox('a-very-long-app-secret-for-testing-1234');

  it('round-trips a secret', () => {
    const envelope = box.encrypt('{"refreshToken":"abc"}');
    expect(envelope).toMatch(/^v1\./);
    expect(envelope).not.toContain('abc');
    expect(box.decrypt(envelope)).toBe('{"refreshToken":"abc"}');
  });

  it('uses a fresh IV for every encryption', () => {
    expect(box.encrypt('same')).not.toBe(box.encrypt('same'));
  });

  it('rejects tampered data and a different key', () => {
    const envelope = box.encrypt('secret');
    const tampered = envelope.slice(0, -2) + (envelope.endsWith('A') ? 'BB' : 'AA');
    expect(() => box.decrypt(tampered)).toThrow();
    expect(() => new SecretBox('another-secret-another-secret-12345').decrypt(envelope)).toThrow();
  });
});
