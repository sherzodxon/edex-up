import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import OpenAI from 'openai';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { uz } from '@edex/shared';
import { aiErrorText } from './openai';

/** SDK'ning haqiqiy xatolari bilan: soxta server javobi → foydalanuvchi matni */
let server: Server;
let reply: { status: number; code: string } | null = null;
beforeAll(async () => {
  server = createServer((_q, s) => {
    if (!reply) return; // javobsiz — vaqt tugaydi
    s.writeHead(reply.status, { 'content-type': 'application/json' }).end(JSON.stringify({ error: { message: 'x', code: reply.code } }));
  });
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
});
afterAll(() => {
  server.closeAllConnections();
  server.close();
});

const fail = (r: typeof reply) => {
  reply = r;
  const ai = new OpenAI({ apiKey: 'test', baseURL: `http://127.0.0.1:${(server.address() as AddressInfo).port}`, maxRetries: 0 });
  return ai.responses.create({ model: 'm', input: 'x' }, { signal: AbortSignal.timeout(300) }).then(() => 'ok', aiErrorText);
};

describe('AI xato matni', () => {
  it("mablag' tugagan, kalit xato, band, vaqt tugagan, umumiy", async () => {
    expect(await fail({ status: 429, code: 'insufficient_quota' })).toBe(uz.ai.noQuota);
    expect(await fail({ status: 401, code: 'invalid_api_key' })).toBe(uz.ai.badKey);
    expect(await fail({ status: 429, code: 'rate_limit_exceeded' })).toBe(uz.ai.busy);
    expect(await fail(null)).toBe(uz.ai.tooLong);
    expect(await fail({ status: 500, code: 'server_error' })).toBe(uz.plan.adviceFailed);
    expect(aiErrorText(new Error('exam questions: incomplete max_output_tokens'))).toBe(uz.ai.tooLong);
  });
});
