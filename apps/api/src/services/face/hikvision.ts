/**
 * Hikvision yuz terminallari (MinMoe / DS-K1T seriyasi) — ISAPI AccessControl + FDLib.
 * Model hali aniq emas: yangi API (SetUp/FDSetUp) bo'lmasa eski so'rovlarga (Record/Modify, FaceDataRecord) o'tiladi.
 * Shaxs: employeeNo = o'quvchi id; yuz kutubxonasi FDID=1 (blackFD) — standart.
 */
import sharp from 'sharp';
import { unseal } from '../../lib/secret-box';
import { storage } from '../storage';
import type { FaceDeviceRef, FacePerson, FaceTerminalAdapter } from './adapter';
import { buildMultipart, IsapiError, isapiRequest, jsonOf, type IsapiTarget } from './isapi';

/** Yuz orqali o'tish muvaffaqiyatli: major 5 (event), minor 75 (MINOR_FACE_VERIFY_PASS). */
export const FACE_PASS = { major: 5, minors: (process.env.FACE_EVENT_MINORS ?? '75').split(',').map(Number) };
const MAX_FACE_BYTES = 200 * 1024;
const TZ = '+05:00';

export function targetOf(d: FaceDeviceRef): IsapiTarget {
  if (!d.host || !d.isapiUser || !d.isapiPasswordEnc) throw new IsapiError("Terminal manzili, login yoki paroli kiritilmagan", 0);
  return { host: d.host.replace(/\/+$/, ''), user: d.isapiUser, password: unseal(d.isapiPasswordEnc) };
}

/** Terminal kutadigan mahalliy vaqt: 2026-12-02T14:05:00+05:00 (Toshkent). */
export function tashkentIso(at: Date) {
  return `${new Date(at.getTime() + 5 * 3600_000).toISOString().slice(0, 19)}${TZ}`;
}

// ---------- So'rov tanalari (sof funksiyalar) ----------
export function userInfoBody(p: FacePerson) {
  return {
    UserInfo: {
      employeeNo: p.id,
      // Ko'p modellarda ism 32 baytgacha
      name: [...p.name].reduce((acc, ch) => (Buffer.byteLength(acc + ch) <= 32 ? acc + ch : acc), ''),
      userType: 'normal',
      Valid: { enable: true, beginTime: '2020-01-01T00:00:00', endTime: '2037-12-31T23:59:59', timeType: 'local' },
      doorRight: '1',
      RightPlan: [{ doorNo: 1, planTemplateNo: '1' }],
    },
  };
}

export const userDeleteBody = (employeeNo: string) => ({ UserInfoDelCond: { EmployeeNoList: [{ employeeNo }] } });
export const faceRecordJson = (employeeNo: string) => ({ faceLibType: 'blackFD', FDID: '1', FPID: employeeNo });

/** Yangi so'rov qo'llab-quvvatlanmasa (eski proshivka) — eski variantga o'tish kerak. */
export const isNotSupported = (e: unknown) =>
  e instanceof IsapiError && (e.status === 404 || e.status === 405 || ['notSupport', 'methodNotAllowed', 'invalidOperation'].includes(e.subStatusCode ?? ''));
const isAlreadyExists = (e: unknown) => e instanceof IsapiError && /AlreadyExist|exist/i.test(e.subStatusCode ?? '');
const isNotFound = (e: unknown) => e instanceof IsapiError && /NotExist|notExist|noData/i.test(e.subStatusCode ?? '');

/** Terminal talabi: JPEG, ~200 KB gacha. Kattaroq bo'lsa kichraytiriladi. */
export async function prepareFace(buf: Buffer) {
  let quality = 85;
  let out = await sharp(buf).rotate().resize(640, 640, { fit: 'inside', withoutEnlargement: true }).jpeg({ quality }).toBuffer();
  while (out.length > MAX_FACE_BYTES && quality > 40) {
    quality -= 10;
    out = await sharp(buf).rotate().resize(480, 480, { fit: 'inside', withoutEnlargement: true }).jpeg({ quality }).toBuffer();
  }
  return out;
}

// ---------- Hodisalar ----------
export type TerminalEvent = { employeeNo: string; occurredAt: Date; serialNo: string | null };
type RawEvent = { major?: number; minor?: number; majorEventType?: number; subEventType?: number; time?: string; employeeNoString?: string; employeeNo?: string | number; serialNo?: number | string };

function toEvent(e: RawEvent, fallbackTime?: string): TerminalEvent | null {
  const major = e.major ?? e.majorEventType;
  const minor = e.minor ?? e.subEventType;
  const emp = e.employeeNoString ?? (e.employeeNo !== undefined ? String(e.employeeNo) : '');
  const time = e.time ?? fallbackTime;
  if (major !== FACE_PASS.major || !FACE_PASS.minors.includes(Number(minor)) || !emp || !time) return null;
  const at = new Date(time);
  if (Number.isNaN(at.getTime())) return null;
  return { employeeNo: emp, occurredAt: at, serialNo: e.serialNo !== undefined ? String(e.serialNo) : null };
}

/** Pull: /ISAPI/AccessControl/AcsEvent javobi. */
export function parseAcsEvents(json: { AcsEvent?: { InfoList?: RawEvent[]; responseStatusStrg?: string; numOfMatches?: number } }) {
  const a = json.AcsEvent;
  return {
    events: (a?.InfoList ?? []).map((e) => toEvent(e)).filter((e): e is TerminalEvent => !!e),
    raw: a?.InfoList?.length ?? 0,
    more: a?.responseStatusStrg === 'MORE',
  };
}

/**
 * Push ("HTTP Listening"): terminal multipart (`event_log` / `AccessControllerEvent` qismi) yoki toza JSON yuboradi.
 * Natija: hodisa (yoki null — yurak urishi va boshqa turlar).
 */
export function parsePushEvent(body: unknown): { event: TerminalEvent | null; heartbeat: boolean } {
  const candidates: unknown[] = [];
  if (body && typeof body === 'object') {
    candidates.push(body);
    for (const v of Object.values(body as Record<string, unknown>)) {
      if (typeof v !== 'string') continue;
      try {
        candidates.push(JSON.parse(v));
      } catch {
        /* JSON emas */
      }
    }
  }
  for (const c of candidates) {
    const o = c as { eventType?: string; dateTime?: string; AccessControllerEvent?: RawEvent };
    if (o?.eventType === 'heartBeat') return { event: null, heartbeat: true };
    if (o?.AccessControllerEvent) return { event: toEvent(o.AccessControllerEvent, o.dateTime), heartbeat: false };
  }
  return { event: null, heartbeat: false };
}

/** Terminaldan [since, until] oralig'idagi yuz qaydlari (sahifalab). */
export async function fetchEvents(t: IsapiTarget, since: Date, until: Date) {
  const searchID = `edex-${Date.now()}`;
  const out: TerminalEvent[] = [];
  for (let pos = 0, page = 0; page < 50; page++) {
    const res = await isapiRequest(t, 'POST', '/ISAPI/AccessControl/AcsEvent?format=json', {
      json: {
        AcsEventCond: {
          searchID,
          searchResultPosition: pos,
          maxResults: 30,
          major: FACE_PASS.major,
          minor: 0,
          startTime: tashkentIso(since),
          endTime: tashkentIso(until),
        },
      },
    });
    const r = parseAcsEvents(jsonOf(res));
    out.push(...r.events);
    pos += r.raw;
    if (!r.more || !r.raw) break;
  }
  return out;
}

/** "Ulanishni tekshirish": model, proshivka, seriya raqami (XML javob). */
export async function deviceInfo(t: IsapiTarget) {
  const res = await isapiRequest(t, 'GET', '/ISAPI/System/deviceInfo');
  const text = res.body.toString('utf8');
  const pick = (tag: string) => text.match(new RegExp(`<${tag}>([^<]*)</${tag}>`))?.[1] ?? null;
  return { model: pick('model'), firmware: pick('firmwareVersion'), serialNumber: pick('serialNumber'), deviceName: pick('deviceName') };
}

// ---------- Adapter ----------
async function upsertUser(t: IsapiTarget, p: FacePerson) {
  const body = userInfoBody(p);
  try {
    await isapiRequest(t, 'PUT', '/ISAPI/AccessControl/UserInfo/SetUp?format=json', { json: body });
  } catch (e) {
    if (!isNotSupported(e)) throw e;
    try {
      await isapiRequest(t, 'POST', '/ISAPI/AccessControl/UserInfo/Record?format=json', { json: body });
    } catch (e2) {
      if (!isAlreadyExists(e2)) throw e2;
      await isapiRequest(t, 'PUT', '/ISAPI/AccessControl/UserInfo/Modify?format=json', { json: body });
    }
  }
}

async function upsertFace(t: IsapiTarget, employeeNo: string, jpeg: Buffer) {
  const mp = () =>
    buildMultipart([
      { name: 'FaceDataRecord', contentType: 'application/json', data: Buffer.from(JSON.stringify(faceRecordJson(employeeNo))) },
      { name: 'img', filename: 'face.jpg', contentType: 'image/jpeg', data: jpeg },
    ]);
  try {
    await isapiRequest(t, 'PUT', '/ISAPI/Intelligent/FDLib/FDSetUp?format=json', { multipart: mp() });
  } catch (e) {
    if (!isNotSupported(e)) throw e;
    try {
      await isapiRequest(t, 'POST', '/ISAPI/Intelligent/FDLib/FaceDataRecord?format=json', { multipart: mp() });
    } catch (e2) {
      if (!isAlreadyExists(e2)) throw e2;
      await isapiRequest(t, 'PUT', '/ISAPI/Intelligent/FDLib/FDModify?format=json', { multipart: mp() });
    }
  }
}

export const hikvisionAdapter: FaceTerminalAdapter = {
  async enroll(device, person, photo) {
    const t = targetOf(device);
    const jpeg = await prepareFace(await storage.readBuffer(photo.key));
    await upsertUser(t, person);
    await upsertFace(t, person.id, jpeg);
  },
  async remove(device, personId) {
    const t = targetOf(device);
    try {
      // Foydalanuvchi o'chirilsa, uning yuzi ham o'chadi
      await isapiRequest(t, 'PUT', '/ISAPI/AccessControl/UserInfo/Delete?format=json', { json: userDeleteBody(personId) });
    } catch (e) {
      if (!isNotFound(e)) throw e;
    }
  },
};
