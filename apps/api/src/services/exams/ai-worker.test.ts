/** Imtihon batch oqimi: soxta OpenAI serveri (haqiqiy SDK bilan) va xotiradagi baza. */
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterAll, beforeAll, expect, it, vi } from 'vitest';

type Job = { id: string; kind: string; status: string; attempts: number; targetId: string; examId: string; model: string; batchId: string | null; error?: string | null };
const db = vi.hoisted(() => ({ jobs: [] as Job[], subs: {} as Record<string, Record<string, unknown>> }));

vi.mock('@edex/db', () => {
  const set = (o: object, data: Record<string, unknown>) => {
    for (const [k, v] of Object.entries(data)) if (!(v && typeof v === 'object' && 'increment' in v)) (o as Record<string, unknown>)[k] = v;
  };
  const prisma = {
    $transaction: (xs: Promise<unknown>[]) => Promise.all(xs),
    aiReviewJob: {
      findMany: async ({ where: w }: { where: { status: unknown; attempts?: number; batchId?: string } }) =>
        db.jobs.filter((j) => j.status === w.status && (w.attempts === undefined || j.attempts === w.attempts) && (!w.batchId || j.batchId === w.batchId) && !('OR' in w)).map((j) => ({ ...j })),
      findUnique: async ({ where }: { where: { id: string } }) => db.jobs.find((j) => j.id === where.id),
      findUniqueOrThrow: async ({ where }: { where: { id: string } }) => db.jobs.find((j) => j.id === where.id),
      update: async ({ where, data }: { where: { id: string }; data: Record<string, unknown> }) => set(db.jobs.find((j) => j.id === where.id)!, data),
      updateMany: async ({ where, data }: { where: { id: { in: string[] } }; data: Record<string, unknown> }) => db.jobs.filter((j) => where.id.in.includes(j.id)).forEach((j) => set(j, data)),
    },
    monthlyExam: { findMany: async () => [{ id: 'e' }], findUnique: async () => null },
    projectSubmission: {
      findUniqueOrThrow: async () => ({
        examId: 'e',
        file: { key: 'k' },
        exam: { projectTask: 'Sayt', referenceFile: null, mockupFile: null, criteria: [{ id: 'c1', name: 'Kod', description: null, maxPoints: 100 }] },
      }),
      update: async ({ where, data }: { where: { id: string }; data: Record<string, unknown> }) => set((db.subs[where.id] ??= {}), data),
      updateMany: async () => {},
      count: async () => 1,
    },
  };
  return { prisma };
});
vi.mock('../notify', () => ({ notifyLater: () => {} }));
vi.mock('../storage', () => ({ storage: { readBuffer: async () => Buffer.from('') } }));
vi.mock('./zip', () => ({ readZip: async () => ({ files: [{ path: 'index.html', content: '<h1>' }], listing: ['index.html'], truncated: false }) }));

let server: Server;
let upload = '';
let created: Record<string, unknown> = {};
beforeAll(async () => {
  server = createServer(async (req, res) => {
    let body = '';
    for await (const c of req) body += c;
    const json = (o: unknown) => res.setHeader('content-type', 'application/json').end(JSON.stringify(o));
    if (req.method === 'POST' && req.url === '/v1/files') return (upload = body), json({ id: 'file-in' });
    if (req.method === 'POST' && req.url === '/v1/batches') return (created = JSON.parse(body)), json({ id: 'b1', status: 'validating' });
    if (req.url === '/v1/batches/b1') return json({ id: 'b1', status: 'completed', output_file_id: 'file-out', error_file_id: 'file-err' });
    if (req.url === '/v1/files/file-out/content') {
      const text = JSON.stringify({ criteria: [{ criterionId: 'c1', score: 80, comment: 'ok' }], mockupMatch: '-', summary: 's', strengths: [], weaknesses: [] });
      const done = { status: 'completed', output: [{ type: 'message', content: [{ type: 'output_text', text }] }], usage: { input_tokens: 10, output_tokens: 5 } };
      return res.end(`${JSON.stringify({ custom_id: 'j1', response: { status_code: 200, body: done }, error: null })}\n`);
    }
    res.statusCode = 404;
    res.end();
  }).listen(0);
  await new Promise((r) => server.once('listening', r));
  process.env.OPENAI_API_KEY = 'test';
  process.env.OPENAI_BASE_URL = `http://127.0.0.1:${(server.address() as AddressInfo).port}/v1`;
});
afterAll(() => {
  server.close();
  delete process.env.OPENAI_API_KEY;
  delete process.env.OPENAI_BASE_URL;
});

it("batch: yuboriladi, natija saqlanadi, natijasi yo'q ish qayta navbatga tushadi", async () => {
  const { runAiWorker } = await import('./ai-worker');
  const job = (id: string): Job => ({ id, kind: 'EXAM_PROJECT', status: 'PENDING', attempts: 0, targetId: `s-${id}`, examId: 'e', model: 'gpt-6.2-sol', batchId: null });
  db.jobs.push(job('j1'), job('j2'));
  await runAiWorker(); // yuboradi va (server darhol tugatadi) yig'adi

  expect(upload).toContain('"custom_id":"j1","method":"POST","url":"/v1/responses"');
  expect(upload).toContain('"custom_id":"j2"');
  expect(created).toMatchObject({ input_file_id: 'file-in', endpoint: '/v1/responses', completion_window: '24h' });
  expect(db.jobs[0]).toMatchObject({ status: 'DONE' });
  expect(db.subs['s-j1']).toMatchObject({ aiStatus: 'DONE', aiResult: { criteria: [{ criterionId: 'c1', score: 80 }] } });
  expect(db.jobs[1]).toMatchObject({ status: 'PENDING', attempts: 1, batchId: null });
});
