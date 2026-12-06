/**
 * Loyiha zip'ini XAVFSIZ o'qish (diskka yozilmaydi, kod HECH QACHON ishga tushirilmaydi):
 * - zip-slip (../) va absolyut yo'llar rad etiladi;
 * - ochilgan hajm ≤ 50 MB, fayllar ≤ 500 (zip bomb himoyasi; e'lon qilingan va haqiqiy baytlar tekshiriladi);
 * - node_modules, .git, dist, build va binar fayllar AI'ga yuborilmaydi;
 * - faqat matnli kod fayllari; token chegarasi (~60K) oshsa — ro'yxat + muhim fayllar.
 */
import yauzl from 'yauzl';

export const MAX_UNZIPPED_BYTES = 50 * 1024 * 1024;
export const MAX_FILES = 500;
export const TOKEN_BUDGET = 60_000;
const CHARS_PER_TOKEN = 4;

const SKIP_DIRS = new Set(['node_modules', '.git', 'dist', 'build', '.next', 'out', 'coverage', '__pycache__', '.venv', 'venv', '.idea', '.vscode']);
const TEXT_EXT = new Set([
  'html', 'htm', 'css', 'scss', 'sass', 'less', 'js', 'mjs', 'cjs', 'ts', 'jsx', 'tsx', 'vue', 'svelte', 'py', 'json', 'md', 'txt',
  'sql', 'sh', 'bash', 'yml', 'yaml', 'xml', 'svg', 'php', 'java', 'kt', 'c', 'h', 'cpp', 'hpp', 'cs', 'go', 'rs', 'rb', 'ini', 'toml', 'env.example',
]);
/** Muhim fayllar birinchi navbatda yuboriladi */
const PRIORITY = [/(^|\/)index\.html?$/i, /(^|\/)(main|app|index)\.(t|j)sx?$/i, /(^|\/)package\.json$/i, /(^|\/)readme\.md$/i, /\.css$/i, /\.py$/i];

export class ZipError extends Error {
  constructor(public code: 'BAD_ZIP' | 'UNSAFE_PATH' | 'TOO_BIG') {
    super(code);
  }
}

/** Yo'l xavfsizmi va AI uchun keraklimi (sof funksiya). */
export function classifyPath(name: string): 'unsafe' | 'skip' | 'text' | 'binary' | 'dir' {
  const p = name.replace(/\\/g, '/');
  if (p.startsWith('/') || /^[a-zA-Z]:/.test(p) || p.split('/').includes('..')) return 'unsafe';
  if (p.endsWith('/')) return 'dir';
  const parts = p.split('/');
  if (parts.some((x) => SKIP_DIRS.has(x)) || parts.some((x) => x.startsWith('.') && x !== '.env.example' && x.length > 1 && x !== '.')) return 'skip';
  const base = parts[parts.length - 1].toLowerCase();
  const ext = base.includes('.') ? base.slice(base.lastIndexOf('.') + 1) : '';
  return TEXT_EXT.has(ext) || TEXT_EXT.has(base) ? 'text' : 'binary';
}

export type CodeFile = { path: string; content: string };
/** files — AI token chegarasiga sig'dirilgan; allFiles — barcha matn fayllar (validator uchun); allNames — o'tkazib yuborilganlari bilan (.env, node_modules) */
export type ZipContents = { files: CodeFile[]; listing: string[]; truncated: boolean; allFiles: CodeFile[]; allNames: string[] };

/** Token chegarasiga sig'diradi: avval muhim fayllar, keyin qisqalari. */
export function fitBudget(files: CodeFile[], budget = TOKEN_BUDGET): { files: CodeFile[]; truncated: boolean } {
  const score = (f: CodeFile) => {
    const i = PRIORITY.findIndex((r) => r.test(f.path));
    return i === -1 ? PRIORITY.length : i;
  };
  const sorted = [...files].sort((a, b) => score(a) - score(b) || a.content.length - b.content.length);
  const out: CodeFile[] = [];
  let used = 0;
  for (const f of sorted) {
    const t = Math.ceil(f.content.length / CHARS_PER_TOKEN);
    if (used + t > budget) continue;
    out.push(f);
    used += t;
  }
  return { files: out.sort((a, b) => a.path.localeCompare(b.path)), truncated: out.length < files.length };
}

export function readZip(buffer: Buffer): Promise<ZipContents> {
  return new Promise((resolve, reject) => {
    yauzl.fromBuffer(buffer, { lazyEntries: true, validateEntrySizes: true, strictFileNames: false }, (err, zip) => {
      if (err || !zip) return reject(new ZipError('BAD_ZIP'));
      const files: CodeFile[] = [];
      const listing: string[] = [];
      const allNames: string[] = [];
      let count = 0;
      let total = 0;
      const fail = (e: ZipError) => {
        zip.close();
        reject(e);
      };
      // yauzl o'zi ham '../' va absolyut yo'llarni rad etadi
      zip.on('error', (e: Error) => fail(new ZipError(/invalid (relative|absolute) path|absolute path/i.test(e.message) ? 'UNSAFE_PATH' : 'BAD_ZIP')));
      zip.on('end', () => {
        const fitted = fitBudget(files);
        resolve({ files: fitted.files, listing, truncated: fitted.truncated, allFiles: files, allNames });
      });
      zip.on('entry', (entry: yauzl.Entry) => {
        const kind = classifyPath(entry.fileName);
        if (kind === 'unsafe') return fail(new ZipError('UNSAFE_PATH'));
        if (kind === 'dir') return zip.readEntry();
        count += 1;
        total += entry.uncompressedSize;
        if (count > MAX_FILES || total > MAX_UNZIPPED_BYTES) return fail(new ZipError('TOO_BIG'));
        if (allNames.length < 2000) allNames.push(entry.fileName);
        if (kind !== 'skip') listing.push(entry.fileName);
        if (kind !== 'text' || entry.uncompressedSize > 512 * 1024) return zip.readEntry();
        zip.openReadStream(entry, (e, stream) => {
          if (e || !stream) return fail(new ZipError('BAD_ZIP'));
          const chunks: Buffer[] = [];
          let size = 0;
          stream.on('data', (c: Buffer) => {
            size += c.length;
            // e'lon qilingan hajm yolg'on bo'lsa ham to'xtatamiz
            if (size > 512 * 1024) stream.destroy();
            else chunks.push(c);
          });
          stream.on('end', () => {
            const content = Buffer.concat(chunks).toString('utf8');
            if (!content.includes('\u0000')) files.push({ path: entry.fileName, content });
            zip.readEntry();
          });
          stream.on('error', () => fail(new ZipError('BAD_ZIP')));
        });
      });
      zip.readEntry();
    });
  });
}
