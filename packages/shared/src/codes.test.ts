import { describe, expect, it } from 'vitest';
import {
  buildContainerUrl,
  generateOwnCode,
  isValidCodeValue,
  isValidOwnCode,
  parseNfcSerial,
  parseScannedText,
} from './codes.js';

describe('parseScannedText', () => {
  it('parses Zwilling QR codes using cc as identifier', () => {
    expect(
      parseScannedText('zwilling://zwillingapp/food-storage/in/?tc=12ML74&s=l&cc=1EC0'),
    ).toEqual({ type: 'zwilling', value: '1EC0', meta: { tc: '12ML74', s: 'l' } });
  });

  it('normalizes case and ignores surrounding whitespace', () => {
    expect(parseScannedText('  ZWILLING://zwillingapp/food-storage/in/?cc=1ec0&tc=x  ')?.value).toBe(
      '1EC0',
    );
  });

  it('rejects Zwilling codes without cc', () => {
    expect(parseScannedText('zwilling://zwillingapp/food-storage/in/?tc=12ML74&s=l')).toBeNull();
  });

  it('parses own Vorratswart URLs, including a base path', () => {
    expect(parseScannedText('https://vorratswart.lan/c/K7Q2MX')).toEqual({
      type: 'vorratswart',
      value: 'K7Q2MX',
      meta: {},
    });
    expect(parseScannedText('https://home.example/vorrat/c/k7q2mx/')?.value).toBe('K7Q2MX');
  });

  it('rejects unrelated text', () => {
    expect(parseScannedText('https://example.com/c/0OI1')).toBeNull();
    expect(parseScannedText('Hallo')).toBeNull();
    expect(parseScannedText('')).toBeNull();
  });
});

describe('NFC serial numbers', () => {
  it('normalizes separators and lowercase', () => {
    expect(parseNfcSerial('04:a2:3f:1b:22:6e:80')?.value).toBe('04A23F1B226E80');
  });

  it('rejects serials that are too short', () => {
    expect(parseNfcSerial('04:a2')).toBeNull();
  });
});

describe('own codes', () => {
  it('generates valid codes', () => {
    let i = 0;
    const code = generateOwnCode((max) => i++ % max);
    expect(code).toHaveLength(6);
    expect(isValidOwnCode(code)).toBe(true);
  });

  it('builds the tag URL without a double slash', () => {
    expect(buildContainerUrl('https://vorratswart.lan/', 'K7Q2MX')).toBe(
      'https://vorratswart.lan/c/K7Q2MX',
    );
  });

  it('validates values per type', () => {
    expect(isValidCodeValue('zwilling', '1EC0')).toBe(true);
    expect(isValidCodeValue('vorratswart', 'K7Q2M0')).toBe(false);
    expect(isValidCodeValue('nfc_uid', '04A23F1B')).toBe(true);
    expect(isValidCodeValue('nfc_uid', '04:A2:3F:1B')).toBe(false);
  });
});
