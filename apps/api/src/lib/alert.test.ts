import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { expect, it } from 'vitest';
import { alertError } from './alert';

it("webhook'ga yuboradi, bir xil xatoni takrorlamaydi", async () => {
  const got: string[] = [];
  const server = createServer((req, res) => {
    let b = '';
    req.on('data', (c) => (b += c));
    req.on('end', () => {
      got.push(JSON.parse(b).text);
      res.end();
    });
  }).listen(0);
  process.env.ALERT_WEBHOOK_URL = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  alertError('test', new Error('baza ulanmadi'));
  alertError('test', new Error('baza ulanmadi'));
  alertError('test', new Error('boshqa xato'));
  await new Promise((r) => setTimeout(r, 300));
  server.close();
  delete process.env.ALERT_WEBHOOK_URL;
  expect(got.sort()).toEqual(['EdEx Up API xatosi (test): Error: baza ulanmadi', 'EdEx Up API xatosi (test): Error: boshqa xato']);
});
