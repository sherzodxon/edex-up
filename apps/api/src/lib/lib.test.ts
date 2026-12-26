import { describe, expect, it } from 'vitest';
import { detectFileKind } from './file-type';
import { personSearch } from './http';
import { parseRange } from './range';

describe('detectFileKind', () => {
  it('zip', () => {
    expect(detectFileKind(Buffer.from([0x50, 0x4b, 3, 4, 0, 0]))).toBe('zip');
    expect(detectFileKind(Buffer.from([0x50, 0x4b, 5, 6, 0, 0]))).toBe('zip');
  });
  it('mp4', () => {
    expect(detectFileKind(Buffer.from('\0\0\0\x20ftypisom', 'latin1'))).toBe('mp4');
  });
  it('webm', () => {
    expect(detectFileKind(Buffer.from([0x1a, 0x45, 0xdf, 0xa3, 0]))).toBe('webm');
  });
  it('jpg va png', () => {
    expect(detectFileKind(Buffer.from([0xff, 0xd8, 0xff, 0xe0]))).toBe('jpg');
    expect(detectFileKind(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d]))).toBe('png');
  });
  it("kengaytmasi .zip bo'lgan exe — rad etiladi", () => {
    expect(detectFileKind(Buffer.from('MZ\x90\0\x03\0', 'latin1'))).toBeNull();
  });
});

describe('parseRange', () => {
  const size = 1000;
  it("Range yo'q", () => expect(parseRange(undefined, size)).toBeNull());
  it('bytes=0-', () => expect(parseRange('bytes=0-', size)).toEqual({ start: 0, end: 999 }));
  it('bytes=100-199', () => expect(parseRange('bytes=100-199', size)).toEqual({ start: 100, end: 199 }));
  it('oxiri hajmdan katta → kesiladi', () => expect(parseRange('bytes=900-5000', size)).toEqual({ start: 900, end: 999 }));
  it('suffiks bytes=-100', () => expect(parseRange('bytes=-100', size)).toEqual({ start: 900, end: 999 }));
  it.each(['bytes=1000-', 'bytes=-', 'bytes=5-1', 'items=0-1', 'bytes=-0'])('%s → invalid', (h) =>
    expect(parseRange(h, size)).toBe('invalid'));
});

describe('personSearch', () => {
  const phones = (q: string) => personSearch(q).map((w) => (w.OR as { phone?: { contains: string } }[]).find((x) => x.phone)?.phone?.contains ?? null);
  it("raqam telefondan qidiriladi, harfli so'zdagi raqam — yo'q", () => {
    expect(phones('+998 90-111')).toEqual(['998', '90111']);
    expect(phones('Ali EN-1')).toEqual([null, null]);
    expect(personSearch('  ')).toEqual([]);
  });
});
