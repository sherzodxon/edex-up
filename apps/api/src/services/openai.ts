/**
 * OpenAI Responses API uchun umumiy qism (vazifa, imtihon, dars maslahati).
 * `store: false` — o'quvchi ishlari OpenAI tomonda javob sifatida saqlanmaydi.
 */
import OpenAI from 'openai';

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

export function outputJson(res: AiResponse): unknown {
  try {
    return JSON.parse(outputText(res) ?? 'null');
  } catch {
    return null;
  }
}
