/** AI tekshiruv sozlamalari: model nomlari va narxlar (1M token uchun $). Narxlar o'zgarsa — faqat shu yer. */
export const AI_MODELS = {
  /** Oylik imtihon loyihasi */
  exam: process.env.AI_EXAM_MODEL || 'gpt-6.2-sol',
  /** Uyga vazifa "AI yordam" */
  homework: process.env.AI_HOMEWORK_MODEL || 'gpt-6-luna',
  /** Vazifa AI tekshiruvi (mezonlar, rasmlar, aniq xatolar) */
  task: process.env.AI_TASK_MODEL || 'gpt-6.2-sol',
  /** Dars hisoboti maslahati (kurs rejasi) */
  planAdvice: process.env.AI_PLAN_MODEL || 'gpt-6-luna',
  /** Dars konspektini boyitish (kurs rejasi) */
  planEnrich: process.env.AI_ENRICH_MODEL || 'gpt-6.2-sol',
  /** O'tilgan mavzulardan test savollari */
  questions: process.env.AI_QUESTIONS_MODEL || 'gpt-6.2-sol',
} as const;

const PRICES: Record<string, { input: number; output: number }> = {
  'gpt-6.3-astra': { input: 8, output: 40 },
  'gpt-6.2-sol': { input: 2, output: 10 },
  'gpt-6-luna': { input: 0.1, output: 0.5 },
};

/** Taxminiy narx mikrodollarda (Batch API — 50% arzon). Noma'lum model — Sol narxi. 272K tokendan uzun so'rov qimmatroq, lekin bizda unga yetmaydi. */
export function costMicroUsd(model: string, inputTokens: number, outputTokens: number, batch: boolean) {
  const p = PRICES[model] ?? PRICES['gpt-6.2-sol'];
  const usd = (inputTokens * p.input + outputTokens * p.output) / 1_000_000;
  return Math.round(usd * (batch ? 0.5 : 1) * 1_000_000);
}

export const aiEnabled = () => !!process.env.OPENAI_API_KEY;
