/**
 * Terminal bilan aloqa qatlami: "mock" (standart) yoki "hikvision" (ISAPI, statik IP). Tanlov: FACE_ADAPTER env.
 * Shaxs identifikatori terminalda = o'quvchi id (employeeNo sifatida).
 */
import { hikvisionAdapter } from './hikvision';

export type FaceDeviceRef = { id: string; name: string; host: string | null; isapiUser?: string | null; isapiPasswordEnc?: string | null };
export type FacePerson = { id: string; name: string };

export interface FaceTerminalAdapter {
  /** Yuz rasmini terminalga yuklash (yoki yangilash) */
  enroll(device: FaceDeviceRef, person: FacePerson, photo: { key: string; mime: string }): Promise<void>;
  /** Shaxsni terminaldan o'chirish */
  remove(device: FaceDeviceRef, personId: string): Promise<void>;
}

const mockAdapter: FaceTerminalAdapter = {
  async enroll(device, person) {
    console.log(`[face:mock] enroll ${person.id} → ${device.name}`);
  },
  async remove(device, personId) {
    console.log(`[face:mock] remove ${personId} ← ${device.name}`);
  },
};

const adapters: Record<string, FaceTerminalAdapter> = { mock: mockAdapter, hikvision: hikvisionAdapter };

export function faceAdapter(): FaceTerminalAdapter {
  const name = process.env.FACE_ADAPTER ?? 'mock';
  const a = adapters[name];
  if (!a) throw new Error(`FACE_ADAPTER=${name} mavjud emas`);
  return a;
}
