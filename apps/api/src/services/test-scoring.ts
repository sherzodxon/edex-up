/** Test natijasini hisoblash — sof funksiya. Javob bermagan savol noto'g'ri hisoblanadi. */
export function scoreTest(
  questions: { id: string; correctIndex: number }[],
  answers: Record<string, number>,
) {
  const results = questions.map((q) => ({
    questionId: q.id,
    chosen: answers[q.id] ?? -1,
    correctIndex: q.correctIndex,
  }));
  return { score: results.filter((r) => r.chosen === r.correctIndex).length, total: questions.length, results };
}
