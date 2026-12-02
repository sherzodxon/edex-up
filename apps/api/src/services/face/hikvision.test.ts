import http from 'node:http';
import type { AddressInfo } from 'node:net';
import sharp from 'sharp';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { seal, unseal } from '../../lib/secret-box';
import { digestAuthorization, parseDigestChallenge } from './isapi';

const photo = vi.hoisted(() => ({ buf: Buffer.alloc(0) }));
vi.mock('../storage', () => ({ storage: { readBuffer: async () => photo.buf } }));

const { fetchEvents, hikvisionAdapter, parseAcsEvents, parsePushEvent, prepareFace, userInfoBody } = await import('./hikvision');

describe('Digest', () => {
  it('RFC 2617 namunasi', () => {
    const ch = parseDigestChallenge('Digest realm="testrealm@host.com", qop="auth,auth-int", nonce="dcd98b7102dd2f0e8b11d0f600bfb0c093", opaque="5ccc069c403ebaf9f0171e9517f40e41"');
    expect(ch).toMatchObject({ realm: 'testrealm@host.com', nonce: 'dcd98b7102dd2f0e8b11d0f600bfb0c093' });
    const h = digestAuthorization(ch!, { method: 'GET', uri: '/dir/index.html', user: 'Mufasa', password: 'Circle Of Life', cnonce: '0a4f113b' });
    expect(h).toContain('response="6629fae49393a05397450978507c4ef1"');
    expect(h).toContain('qop=auth');
    expect(h).toContain('nc=00000001');
  });
  it('Basic challenge Digest emas', () => {
    expect(parseDigestChallenge('Basic realm="x"')).toBeNull();
  });
});

describe('secret-box', () => {
  it('shifrlaydi va ochadi, buzilgan qiymat rad etiladi', () => {
    const s = seal('parol-123');
    expect(s).not.toContain('parol');
    expect(unseal(s)).toBe('parol-123');
    const [v, iv, tag, ct] = s.split('.');
    const bad = [v, iv, tag, Buffer.from('x' + Buffer.from(ct, 'base64').toString('latin1').slice(1), 'latin1').toString('base64')].join('.');
    expect(() => unseal(bad)).toThrow();
  });
});

describe('tana va hodisalar', () => {
  it('ism 32 baytgacha qisqartiriladi', () => {
    const name = userInfoBody({ id: 's1', name: "Sho'xrux O'g'ilxonovich Abdurahmonov" }).UserInfo.name;
    expect(Buffer.byteLength(name)).toBeLessThanOrEqual(32);
  });
  it('push: multipart event_log, yurak urishi, boshqa turdagi hodisa', () => {
    const ev = {
      dateTime: '2026-12-02T14:05:31+05:00',
      eventType: 'AccessControllerEvent',
      AccessControllerEvent: { majorEventType: 5, subEventType: 75, employeeNoString: 'stu1', serialNo: 901 },
    };
    expect(parsePushEvent({ event_log: JSON.stringify(ev) }).event).toEqual({ employeeNo: 'stu1', occurredAt: new Date('2026-12-02T09:05:31Z'), serialNo: '901' });
    expect(parsePushEvent(ev).event?.employeeNo).toBe('stu1');
    expect(parsePushEvent({ eventType: 'heartBeat' })).toEqual({ event: null, heartbeat: true });
    expect(parsePushEvent({ ...ev, AccessControllerEvent: { ...ev.AccessControllerEvent, subEventType: 76 } }).event).toBeNull();
    expect(parsePushEvent({ ...ev, AccessControllerEvent: { majorEventType: 5, subEventType: 75 } }).event).toBeNull();
  });
  it('pull: faqat yuz orqali o\'tishlar, MORE belgisi', () => {
    const r = parseAcsEvents({
      AcsEvent: {
        responseStatusStrg: 'MORE',
        InfoList: [
          { major: 5, minor: 75, time: '2026-12-02T14:00:00+05:00', employeeNoString: 'a', serialNo: 1 },
          { major: 5, minor: 21, time: '2026-12-02T14:01:00+05:00', serialNo: 2 },
        ],
      },
    });
    expect(r.events.map((e) => e.employeeNo)).toEqual(['a']);
    expect(r.raw).toBe(2);
    expect(r.more).toBe(true);
  });
  it('rasm 200 KB gacha JPEG', async () => {
    const big = await sharp({ create: { width: 3000, height: 3000, channels: 3, background: '#808080', noise: { type: 'gaussian', mean: 128, sigma: 60 } } }).png().toBuffer();
    const out = await prepareFace(big);
    expect(out.length).toBeLessThanOrEqual(200 * 1024);
    expect(out.subarray(0, 2)).toEqual(Buffer.from([0xff, 0xd8]));
  });
});

// ---------- Soxta terminal: Digest + eski proshivka (SetUp/FDSetUp yo'q) ----------
type Hit = { method: string; url: string; body: Buffer; ctype: string };
const hits: Hit[] = [];
const USER = 'admin';
const PASS = 'Terminal-123';
let server: http.Server;
let host = '';

function authorized(req: http.IncomingMessage) {
  const h = req.headers.authorization;
  if (!h?.startsWith('Digest ')) return false;
  const f = Object.fromEntries([...h.slice(7).matchAll(/(\w+)=(?:"([^"]*)"|([^,\s]+))/g)].map((m) => [m[1], m[2] ?? m[3]]));
  const expect = digestAuthorization({ realm: 'DS-K1T341', nonce: 'n0nce', qop: 'auth' }, { method: req.method!, uri: f.uri, user: USER, password: PASS, cnonce: f.cnonce });
  return expect.includes(`response="${f.response}"`) && f.username === USER;
}

beforeAll(async () => {
  server = http.createServer((req, res) => {
    const chunks: Buffer[] = [];
    req.on('data', (c: Buffer) => chunks.push(c));
    req.on('end', () => {
      if (!authorized(req)) {
        res.writeHead(401, { 'WWW-Authenticate': 'Digest realm="DS-K1T341", nonce="n0nce", qop="auth"' });
        return res.end();
      }
      const hit = { method: req.method!, url: req.url!, body: Buffer.concat(chunks), ctype: String(req.headers['content-type']) };
      hits.push(hit);
      const json = (code: number, body: unknown) => {
        res.writeHead(code, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify(body));
      };
      const path = req.url!.split('?')[0];
      if (path.endsWith('/UserInfo/SetUp') || path.endsWith('/FDLib/FDSetUp')) return json(404, { statusCode: 4, statusString: 'Invalid Operation', subStatusCode: 'notSupport' });
      if (path.endsWith('/UserInfo/Record')) return json(400, { statusCode: 6, subStatusCode: 'employeeNoAlreadyExist' });
      if (path.endsWith('/AcsEvent')) {
        const pos = JSON.parse(hit.body.toString()).AcsEventCond.searchResultPosition as number;
        const list = pos === 0
          ? [{ major: 5, minor: 75, time: '2026-12-02T14:00:00+05:00', employeeNoString: 'a', serialNo: 1 }, { major: 5, minor: 1, time: '2026-12-02T14:00:01+05:00', serialNo: 2 }]
          : [{ major: 5, minor: 75, time: '2026-12-02T14:02:00+05:00', employeeNoString: 'b', serialNo: 3 }];
        return json(200, { AcsEvent: { responseStatusStrg: pos === 0 ? 'MORE' : 'OK', InfoList: list } });
      }
      json(200, { statusCode: 1, statusString: 'OK' });
    });
  });
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
  host = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});
afterAll(() => new Promise<void>((r) => server.close(() => r())));

describe('Hikvision adapter (soxta terminal)', () => {
  const device = () => ({ id: 'd1', name: 'Kirish', host, isapiUser: USER, isapiPasswordEnc: seal(PASS) });

  it("yangi so'rov yo'q bo'lsa eski variantlarga o'tadi va rasm multipart bilan ketadi", async () => {
    photo.buf = await sharp({ create: { width: 400, height: 400, channels: 3, background: '#888' } }).png().toBuffer();
    hits.length = 0;
    await hikvisionAdapter.enroll(device(), { id: 'stu1', name: 'Ali Valiyev' }, { key: 'k', mime: 'image/png' });
    expect(hits.map((h) => `${h.method} ${h.url.split('?')[0]}`)).toEqual([
      'PUT /ISAPI/AccessControl/UserInfo/SetUp',
      'POST /ISAPI/AccessControl/UserInfo/Record',
      'PUT /ISAPI/AccessControl/UserInfo/Modify',
      'PUT /ISAPI/Intelligent/FDLib/FDSetUp',
      'POST /ISAPI/Intelligent/FDLib/FaceDataRecord',
    ]);
    const face = hits[4];
    expect(face.ctype).toMatch(/^multipart\/form-data; boundary=/);
    expect(face.body.toString('latin1')).toContain('"FPID":"stu1"');
    expect(face.body.includes(Buffer.from([0xff, 0xd8, 0xff]))).toBe(true);
    expect(JSON.parse(hits[2].body.toString()).UserInfo.employeeNo).toBe('stu1');
  });

  it("o'chirish", async () => {
    hits.length = 0;
    await hikvisionAdapter.remove(device(), 'stu1');
    expect(hits[0].url).toContain('/UserInfo/Delete');
    expect(JSON.parse(hits[0].body.toString())).toEqual({ UserInfoDelCond: { EmployeeNoList: [{ employeeNo: 'stu1' }] } });
  });

  it("noto'g'ri parol — tushunarli xato", async () => {
    await expect(hikvisionAdapter.remove({ ...device(), isapiPasswordEnc: seal('xato') }, 'x')).rejects.toThrow(/parol/);
  });

  it('qaydlar sahifalab olinadi', async () => {
    const events = await fetchEvents({ host, user: USER, password: PASS }, new Date('2026-12-02T08:00:00Z'), new Date('2026-12-02T10:00:00Z'));
    expect(events.map((e) => [e.employeeNo, e.serialNo])).toEqual([
      ['a', '1'],
      ['b', '3'],
    ]);
  });
});
