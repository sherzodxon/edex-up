import { describe, expect, it } from 'vitest';
import yazl from 'yazl';
import { classifyPath, fitBudget, MAX_FILES, readZip, ZipError } from './zip';

function makeZip(entries: [string, string | Buffer][]): Promise<Buffer> {
  const z = new yazl.ZipFile();
  for (const [name, body] of entries) z.addBuffer(Buffer.isBuffer(body) ? body : Buffer.from(body), name);
  z.end();
  return new Promise((resolve) => {
    const chunks: Buffer[] = [];
    z.outputStream.on('data', (c: Buffer) => chunks.push(c));
    z.outputStream.on('end', () => resolve(Buffer.concat(chunks)));
  });
}

describe('classifyPath', () => {
  it('zip-slip va absolyut yo\'llar xavfli', () => {
    expect(classifyPath('../etc/passwd')).toBe('unsafe');
    expect(classifyPath('a/../../x.js')).toBe('unsafe');
    expect(classifyPath('/abs/x.js')).toBe('unsafe');
    expect(classifyPath('C:\\x.js')).toBe('unsafe');
    expect(classifyPath('a\\..\\x.js')).toBe('unsafe');
  });
  it('filtrlar', () => {
    expect(classifyPath('node_modules/react/index.js')).toBe('skip');
    expect(classifyPath('.git/config')).toBe('skip');
    expect(classifyPath('dist/app.js')).toBe('skip');
    expect(classifyPath('src/app.tsx')).toBe('text');
    expect(classifyPath('img/logo.png')).toBe('binary');
    expect(classifyPath('src/')).toBe('dir');
  });
});

describe('fitBudget', () => {
  it('chegaradan oshsa muhim fayllar qoladi va truncated belgilanadi', () => {
    const files = [
      { path: 'index.html', content: 'x'.repeat(400) },
      { path: 'big.js', content: 'x'.repeat(4000) },
    ];
    const r = fitBudget(files, 200);
    expect(r.files.map((f) => f.path)).toEqual(['index.html']);
    expect(r.truncated).toBe(true);
  });
});

describe('readZip', () => {
  it('matnli fayllarni o\'qiydi, keraksizlarni tashlaydi', async () => {
    const buf = await makeZip([
      ['index.html', '<h1>Salom</h1>'],
      ['node_modules/x/index.js', 'junk'],
      ['logo.png', Buffer.from([0x89, 0x50, 0x4e, 0x47])],
    ]);
    const r = await readZip(buf);
    expect(r.files).toEqual([{ path: 'index.html', content: '<h1>Salom</h1>' }]);
    expect(r.listing).toEqual(['index.html', 'logo.png']);
  });
  it('zip-slip rad etiladi', async () => {
    const buf = await makeZip([['ok.js', '1']]);
    // yazl '..' ni qabul qilmaydi — nomni baytlarda almashtiramiz (bir xil uzunlik)
    const evil = Buffer.from(buf.toString('latin1').replaceAll('ok.js', '../.j'), 'latin1');
    await expect(readZip(evil)).rejects.toMatchObject({ code: 'UNSAFE_PATH' });
  });
  it('fayllar soni chegarasi (zip bomb)', async () => {
    const entries = Array.from({ length: MAX_FILES + 1 }, (_, i) => [`f${i}.txt`, 'a'] as [string, string]);
    await expect(readZip(await makeZip(entries))).rejects.toMatchObject({ code: 'TOO_BIG' });
  });
  it('ochilgan hajm chegarasi (zip bomb)', async () => {
    const big = Buffer.alloc(26 * 1024 * 1024, 0x61);
    await expect(readZip(await makeZip([['a.txt', big], ['b.txt', big]]))).rejects.toMatchObject({ code: 'TOO_BIG' });
  });
  it('buzuq fayl', async () => {
    await expect(readZip(Buffer.from('not a zip'))).rejects.toBeInstanceOf(ZipError);
  });
});
