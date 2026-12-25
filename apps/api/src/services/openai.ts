/**
 * OpenAI Responses API uchun umumiy qism (vazifa, imtihon, dars maslahati).
 * `store: false` — o'quvchi ishlari OpenAI tomonda javob sifatida saqlanmaydi.
 */
import OpenAI from 'openai';
import { uz } from '@edex/shared';

export type AiParams = OpenAI.Responses.ResponseCreateParamsNonStreaming;
/** SDK javobi ham, batch faylidagi xom javob ham shu ko'rinishga mos */
export type AiResponse = Pick<OpenAI.Responses.Response, 'status' | 'output' | 'usage'>;
type InputPart = OpenAI.Responses.ResponseInputContent;

let client: OpenAI | null = null;
export const openai = () => (client ??= new OpenAI());

export const textPart = (text: string): InputPart => ({ type: 'input_text', text });
export const imagePart = (base64: string, mime = 'image/jpeg'): InputPart => ({ type: 'input_image', image_url: `data:${mime};base64,${base64}`, detail: 'high' });

/** Qat'iy JSON javob (structured outputs) */
export const jsonFormat = (name: string, description: string, schema: Record<string, unknown>): OpenAI.Responses.ResponseTextConfig => ({
  format: { type: 'json_schema', name, description, schema, strict: true },
});

/** Javob matni; rad etilgan, kesilgan yoki bo'sh bo'lsa — null. */
export function outputText(res: AiResponse): string | null {
  if (res.status !== 'completed') return null;
  const parts = res.output.flatMap((o) => (o.type === 'message' ? o.content : []));
  if (parts.some((p) => p.type === 'refusal')) return null;
  return parts.map((p) => (p.type === 'output_text' ? p.text : '')).join('').trim() || null;
}

/** AI xatosining foydalanuvchiga tushunarli sababi: hisobda mablag' yo'q, kalit xato, ulgurmadi yoki umumiy. */
export function aiErrorText(e: unknown): string {
  const { status, code, name, message } = (e ?? {}) as { status?: number; code?: string; name?: string; message?: string };
  if (code === 'insufficient_quota') return uz.ai.noQuota;
  if (status === 401 || status === 403) return uz.ai.badKey;
  if (status === 429) return uz.ai.busy;
  // SDK xatolarida name har doim "Error" — sinfi bo'yicha tekshiriladi
  if (e instanceof OpenAI.APIUserAbortError || e instanceof OpenAI.APIConnectionTimeoutError || name === 'TimeoutError' || name === 'AbortError' || message?.includes('max_output_tokens'))
    return uz.ai.tooLong;
  return uz.plan.adviceFailed;
}

export function outputJson(res: AiResponse): unknown {
  try {
    return JSON.parse(outputText(res) ?? 'null');
  } catch {
    return null;
  }
}
