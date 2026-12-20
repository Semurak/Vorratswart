import { describe, expect, it } from 'vitest';
import { retryDelayMs } from '../src/core/outbox.js';

describe('outbox retry delay', () => {
  it('doubles per attempt and is capped at six hours', () => {
    expect(retryDelayMs(1)).toBe(30_000);
    expect(retryDelayMs(2)).toBe(60_000);
    expect(retryDelayMs(20)).toBe(6 * 60 * 60 * 1000);
  });
});
