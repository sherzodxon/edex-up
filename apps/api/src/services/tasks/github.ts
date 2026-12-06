/**
 * GitHub repo nusxasi: faqat github.com dagi ochiq repo; topshirilgan paytdagi commit zip'i saqlanadi
 * (muddatdan keyingi o'zgarishlar hisobga olinmaydi). So'rovlar faqat qat'iy GitHub hostlariga — SSRF yo'q.
 */
import { uz } from '@edex/shared';
import { HttpError } from '../../lib/http';
import { readZip, ZipError, type ZipContents } from '../exams/zip';

const ALLOWED = new Set(['api.github.com', 'codeload.github.com']);
const NAME = /^[\w.-]{1,100}$/;

/** https://github.com/owner/repo[.git][/tree/branch] → { owner, repo, ref } yoki null */
export function parseGithubUrl(url: string): { owner: string; repo: string; ref: string | null } | null {
  let u: URL;
  try {
    u = new URL(url);
  } catch {
    return null;
  }
  if (u.protocol !== 'https:' || !/^(www\.)?github\.com$/i.test(u.hostname)) return null;
  const [owner, rawRepo, kind, ...rest] = u.pathname.split('/').filter(Boolean);
  const repo = rawRepo?.replace(/\.git$/i, '');
  if (!owner || !repo || !NAME.test(owner) || !NAME.test(repo)) return null;
  const ref = kind === 'tree' && rest.length ? rest.join('/') : null;
  if (ref && !/^[\w./-]{1,200}$/.test(ref)) return null;
  return { owner, repo, ref };
}

async function gh(url: string) {
  const res = await fetch(url, {
    headers: {
      Accept: 'application/vnd.github+json',
      'User-Agent': 'edex-up-lms',
      ...(process.env.GITHUB_TOKEN && { Authorization: `Bearer ${process.env.GITHUB_TOKEN}` }),
    },
    signal: AbortSignal.timeout(20_000),
  });
  if (!ALLOWED.has(new URL(res.url).hostname)) throw new HttpError(400, uz.task.githubBad);
  return res;
}

/** Commit SHA va zip (hajm chegarasi bilan). Zip xavfsizligi (zip-slip, hajm) darhol tekshiriladi. */
export async function snapshotRepo(url: string, maxBytes: number): Promise<{ sha: string; zip: Buffer; contents: ZipContents }> {
  const p = parseGithubUrl(url);
  if (!p) throw new HttpError(400, uz.task.githubBad);
  const c = await gh(`https://api.github.com/repos/${p.owner}/${p.repo}/commits/${encodeURIComponent(p.ref ?? 'HEAD')}`).catch((e) => {
    if (e instanceof HttpError) throw e;
    throw new HttpError(502, uz.task.githubDown);
  });
  if (c.status === 404 || c.status === 401 || c.status === 422) throw new HttpError(400, uz.task.githubBad);
  if (!c.ok) throw new HttpError(502, uz.task.githubDown);
  const sha = ((await c.json()) as { sha?: string }).sha;
  if (!sha || !/^[0-9a-f]{40}$/.test(sha)) throw new HttpError(502, uz.task.githubDown);

  const z = await gh(`https://codeload.github.com/${p.owner}/${p.repo}/zip/${sha}`).catch((e) => {
    if (e instanceof HttpError) throw e;
    throw new HttpError(502, uz.task.githubDown);
  });
  if (!z.ok || !z.body) throw new HttpError(502, uz.task.githubDown);
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of z.body as unknown as AsyncIterable<Uint8Array>) {
    size += chunk.length;
    if (size > maxBytes) throw new HttpError(400, uz.task.githubTooBig(Math.round(maxBytes / 1024 / 1024)));
    chunks.push(Buffer.from(chunk));
  }
  const zip = Buffer.concat(chunks);
  let contents: ZipContents;
  try {
    contents = await readZip(zip);
  } catch (e) {
    if (e instanceof ZipError) throw new HttpError(400, e.code === 'UNSAFE_PATH' ? uz.exam.errZipUnsafe : uz.exam.errBadZip);
    throw e;
  }
  return { sha, zip, contents };
}
