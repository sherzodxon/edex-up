/** AI tekshiruv sozlamalari: model nomlari va narxlar (1M token uchun $). Narxlar o'zgarsa — faqat shu yer. */
export const AI_MODELS = {
  /** Oylik imtihon loyihasi */
  exam: process.env.AI_EXAM_MODEL ?? 'claude-sonnet-5-5',
  /** Uyga vazifa "AI yordam" */
  homework: process.env.AI_HOMEWORK_MODEL ?? 'claude-haiku-5-5',
  /** Vazifa AI tekshiruvi (mezonlar, rasmlar, aniq xatolar) */
  task: process.env.AI_TASK_MODEL ?? 'claude-opus-5-5',
  /** Dars hisoboti maslahati (kurs rejasi) */
  planAdvice: process.env.AI_PLAN_MODEL ?? 'claude-haiku-5-5',
} as const;

const PRICES: Record<string, { input: number; output: number }> = {
  'claude-opus-5-5': { input: 4, output: 20 },
  'claude-sonnet-5-5': { input: 2, output: 10 },
  'claude-haiku-5-5': { input: 0.1, output: 0.5 },
};

/** Taxminiy narx mikrodollarda (Batches API — 50% arzon). Noma'lum model — Sonnet narxi. */
export function costMicroUsd(model: string, inputTokens: number, outputTokens: number, batch: boolean) {
  const p = PRICES[model] ?? PRICES['claude-sonnet-5-5'];
  const usd = (inputTokens * p.input + outputTokens * p.output) / 1_000_000;
  return Math.round(usd * (batch ? 0.5 : 1) * 1_000_000);
}

export const aiEnabled = () => !!process.env.ANTHROPIC_API_KEY;
