/**
 * AI navbati: AiReviewJob (PENDING → BATCHED/RUNNING → DONE | FAILED), 3 urinish, eksponensial kutish.
 * Oylik imtihon yopilgach ishlar Message Batches API orqali (50% arzon); qayta urinish va uyga vazifa — to'g'ridan-to'g'ri.
 * FAILED bo'lsa ustoz qo'lda baholaydi.
 */
import Anthropic from '@anthropic-ai/sdk';
import { prisma, type Prisma } from '@edex/db';
import { uz } from '@edex/shared';
import { notifyLater } from '../notify';
import { AI_MODELS, aiEnabled, costMicroUsd } from './ai-config';
import { buildHomeworkParams, buildReviewParams, parseHomework, parseReview, type CriterionInput } from './ai';
import { storage } from '../storage';
import { readZip } from './zip';
import { buildTaskParams, parseTaskReview } from '../tasks/ai-task';

export const MAX_AI_ATTEMPTS = 3;
const fileBytes = (key: string) => storage.readBuffer(key);

let client: Anthropic | null = null;
const anthropic = () => (client ??= new Anthropic());

/** Eksponensial kutish: 1, 2, 4 daqiqa */
export const backoffMs = (attempts: number) => 60_000 * 2 ** Math.max(0, attempts - 1);

export async function enqueueProjectReview(submissionId: string, examId: string) {
  await prisma.$transaction([
    prisma.aiReviewJob.deleteMany({ where: { targetId: submissionId, status: { in: ['PENDING', 'FAILED'] } } }),
    prisma.aiReviewJob.create({ data: { kind: 'EXAM_PROJECT', targetId: submissionId, examId, model: AI_MODELS.exam } }),
    prisma.projectSubmission.update({ where: { id: submissionId }, data: { aiStatus: 'PENDING' } }),
  ]);
}

export async function enqueueHomeworkReview(submissionId: string, model: string = AI_MODELS.homework) {
  // eski kutilayotgan ish (oldingi yuborish) keraksiz
  await prisma.aiReviewJob.deleteMany({ where: { targetId: submissionId, kind: 'HOMEWORK', status: 'PENDING' } });
  await prisma.aiReviewJob.create({ data: { kind: 'HOMEWORK', targetId: submissionId, model } });
  await prisma.submission.update({ where: { id: submissionId }, data: { aiStatus: 'PENDING' } });
}

/** Loyiha so'rovini yig'adi (o'quvchi zip, namuna yechim, maket rasmi). */
async function projectParams(submissionId: string) {
  const s = await prisma.projectSubmission.findUniqueOrThrow({
    where: { id: submissionId },
    include: {
      file: true,
      exam: { include: { criteria: { orderBy: { position: 'asc' } }, referenceFile: true, mockupFile: true } },
    },
  });
  // havola bilan topshirilgan ish AI'ga yuborilmaydi (navbatga qo'yilmaydi)
  if (!s.file) throw new Error('submission has no zip');
  const student = await readZip(await fileBytes(s.file.key));
  const reference = s.exam.referenceFile ? (await readZip(await fileBytes(s.exam.referenceFile.key))).files : null;
  const mockup = s.exam.mockupFile
    ? { mime: (s.exam.mockupFile.mime === 'image/png' ? 'image/png' : 'image/jpeg') as 'image/png' | 'image/jpeg', base64: (await fileBytes(s.exam.mockupFile.key)).toString('base64') }
    : null;
  const criteria: CriterionInput[] = s.exam.criteria.map((c) => ({ id: c.id, name: c.name, description: c.description, maxPoints: c.maxPoints }));
  return {
    params: buildReviewParams({ model: AI_MODELS.exam, task: s.exam.projectTask ?? '', criteria, student, reference, mockup }),
    criteria,
    truncated: student.truncated,
    examId: s.examId,
  };
}

async function finishJob(jobId: string, data: Prisma.AiReviewJobUpdateInput) {
  await prisma.aiReviewJob.update({ where: { id: jobId }, data });
}

/** Xato yoki noto'g'ri javob: keyingi urinish yoki FAILED. */
async function failOrRetry(job: { id: string; attempts: number; kind: string; targetId: string }, error: string) {
  const attempts = job.attempts + 1;
  if (attempts >= MAX_AI_ATTEMPTS) {
    await finishJob(job.id, { status: 'FAILED', attempts, error: error.slice(0, 500) });
    if (job.kind === 'EXAM_PROJECT') await prisma.projectSubmission.update({ where: { id: job.targetId }, data: { aiStatus: 'FAILED' } });
    else await prisma.submission.update({ where: { id: job.targetId }, data: { aiStatus: 'FAILED' } });
  } else {
    await finishJob(job.id, { status: 'PENDING', attempts, error: error.slice(0, 500), nextRunAt: new Date(Date.now() + backoffMs(attempts)), batchId: null });
  }
}

/** Natijani saqlash; imtihonning barcha ishlari tayyor bo'lsa — ustozga xabar. */
async function saveProjectResult(jobId: string, submissionId: string, review: unknown, truncated: boolean, usage: { input: number; output: number }, batch: boolean) {
  const job = await prisma.aiReviewJob.findUniqueOrThrow({ where: { id: jobId } });
  await prisma.$transaction([
    prisma.aiReviewJob.update({
      where: { id: jobId },
      data: {
        status: 'DONE',
        inputTokens: { increment: usage.input },
        outputTokens: { increment: usage.output },
        costMicroUsd: { increment: costMicroUsd(job.model, usage.input, usage.output, batch) },
        error: null,
      },
    }),
    prisma.projectSubmission.update({
      where: { id: submissionId },
      data: { aiStatus: 'DONE', aiResult: review as Prisma.InputJsonValue, aiTruncated: truncated },
    }),
  ]);
  if (job.examId) await notifyIfAllReady(job.examId);
}

async function notifyIfAllReady(examId: string) {
  const waiting = await prisma.projectSubmission.count({ where: { examId, aiStatus: { in: ['PENDING', 'RUNNING'] } } });
  if (waiting) return;
  const exam = await prisma.monthlyExam.findUnique({ where: { id: examId }, select: { group: { select: { name: true, teacherId: true } } } });
  const pending = await prisma.projectSubmission.count({ where: { examId, approvedAt: null } });
  if (exam?.group.teacherId && pending)
    notifyLater([exam.group.teacherId], {
      kind: 'EXAM',
      title: uz.exam.notifyAiReadyTitle(exam.group.name),
      body: uz.exam.notifyAiReadyBody(pending),
      data: { screen: 'exam', id: examId },
      dedupeKey: `ai-ready:${examId}`,
    });
}

/** Bitta ishni to'g'ridan-to'g'ri chaqiriq bilan (qayta urinish va uyga vazifa). Javob noto'g'ri bo'lsa 1 marta qayta so'raladi. */
async function runDirect(job: { id: string; attempts: number; kind: string; targetId: string; model: string }) {
  await finishJob(job.id, { status: 'RUNNING' });
  try {
    let usage = { input: 0, output: 0 };
    const call = async (params: Anthropic.MessageCreateParamsNonStreaming) => {
      // Opus 5.5 / Sonnet 5.5: rad etilsa server o'zi mos modelda davom etadi; Haiku'da bu imkoniyat yo'q
      const res =
        params.model === 'claude-sonnet-5-5' || params.model === 'claude-opus-5-5'
          ? await anthropic().beta.messages.create({ ...params, betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default' } as Anthropic.Beta.MessageCreateParamsNonStreaming)
          : await anthropic().messages.create(params);
      usage = { input: usage.input + res.usage.input_tokens, output: usage.output + res.usage.output_tokens };
      return res as Anthropic.Message;
    };

    if (job.kind === 'EXAM_PROJECT') {
      const { params, criteria, truncated } = await projectParams(job.targetId);
      let res = await call(params);
      let review = parseReview(res.content, res.stop_reason, criteria);
      if (!review) {
        res = await call(params);
        review = parseReview(res.content, res.stop_reason, criteria);
      }
      if (!review) {
        await addUsage(job.id, job.model, usage, false);
        return failOrRetry(job, 'AI javobi talabga mos emas');
      }
      await saveProjectResult(job.id, job.targetId, review, truncated, usage, false);
      return;
    }

    const sub = await prisma.submission.findUniqueOrThrow({
      where: { id: job.targetId },
      include: {
        file: true,
        images: { include: { file: true }, orderBy: { position: 'asc' } },
        assignment: { include: { criteria: { orderBy: { position: 'asc' } }, attachments: { include: { file: true }, orderBy: { position: 'asc' } } } },
      },
    });
    const validation = (sub.validation as { issues?: { file: string; line?: number; severity: string; message: string }[] } | null)?.issues;

    // Mezonli vazifa (AI usuli): kod, matn, havola, rasmlar (ustoz maketi bilan solishtirish)
    if (sub.assignment.criteria.length) {
      const zip = sub.file ? await readZip(await fileBytes(sub.file.key)) : null;
      const b64 = async (key: string) => (await fileBytes(key)).toString('base64');
      const a = sub.assignment;
      const criteria = a.criteria.map((c) => ({ id: c.id, name: c.name, description: c.description, maxPoints: c.maxPoints }));
      const params = buildTaskParams({
        model: job.model,
        title: a.title,
        description: a.description,
        criteria,
        materials: {
          links: a.attachments.filter((x) => x.url).map((x) => `${x.title ? `${x.title}: ` : ''}${x.url}`),
          images: await Promise.all(a.attachments.filter((x) => x.file).slice(0, 4).map((x) => b64(x.file!.key))),
        },
        student: {
          files: zip?.files ?? [],
          listing: zip?.listing ?? [],
          truncated: zip?.truncated ?? false,
          validation: validation ?? [],
          text: sub.text,
          url: sub.url,
          githubUrl: sub.githubUrl,
          images: await Promise.all(sub.images.map((x) => b64(x.file.key))),
        },
      });
      let res = await call(params);
      let review = parseTaskReview(res.content, res.stop_reason, criteria);
      if (!review) {
        res = await call(params);
        review = parseTaskReview(res.content, res.stop_reason, criteria);
      }
      await addUsage(job.id, job.model, usage, false);
      if (!review) return failOrRetry(job, 'AI javobi talabga mos emas');
      await prisma.$transaction([
        prisma.aiReviewJob.update({ where: { id: job.id }, data: { status: 'DONE', error: null } }),
        prisma.submission.update({ where: { id: job.targetId }, data: { aiStatus: 'DONE', aiResult: review as unknown as Prisma.InputJsonValue } }),
      ]);
      return;
    }

    if (!sub.file) throw new Error('submission has no zip');
    const student = await readZip(await fileBytes(sub.file.key));
    const params = buildHomeworkParams({ model: job.model, title: sub.assignment.title, description: sub.assignment.description, student, validation });
    let res = await call(params);
    let fb = parseHomework(res.content, res.stop_reason);
    if (!fb) {
      res = await call(params);
      fb = parseHomework(res.content, res.stop_reason);
    }
    await addUsage(job.id, job.model, usage, false);
    if (!fb) return failOrRetry(job, 'AI javobi talabga mos emas');
    await prisma.$transaction([
      prisma.aiReviewJob.update({ where: { id: job.id }, data: { status: 'DONE', error: null } }),
      prisma.submission.update({ where: { id: job.targetId }, data: { aiStatus: 'DONE', aiResult: fb } }),
    ]);
  } catch (e) {
    await failOrRetry(job, e instanceof Error ? e.message : String(e));
  }
}

async function addUsage(jobId: string, model: string, usage: { input: number; output: number }, batch: boolean) {
  await prisma.aiReviewJob.update({
    where: { id: jobId },
    data: { inputTokens: { increment: usage.input }, outputTokens: { increment: usage.output }, costMicroUsd: { increment: costMicroUsd(model, usage.input, usage.output, batch) } },
  });
}

/** Yopilgan imtihonlarning birinchi urinishdagi ishlari bitta batch'ga. */
async function submitBatch() {
  const jobs = await prisma.aiReviewJob.findMany({
    where: { kind: 'EXAM_PROJECT', status: 'PENDING', attempts: 0, nextRunAt: { lte: new Date() }, examId: { not: null } },
    take: 200,
  });
  const closed = new Set(
    (await prisma.monthlyExam.findMany({ where: { id: { in: jobs.map((j) => j.examId!) }, status: { in: ['GRADING', 'FINISHED'] } }, select: { id: true } })).map((e) => e.id),
  );
  const ready = jobs.filter((j) => closed.has(j.examId!));
  if (!ready.length) return;
  const requests: Anthropic.Messages.BatchCreateParams.Request[] = [];
  for (const j of ready) {
    try {
      const { params } = await projectParams(j.targetId);
      requests.push({ custom_id: j.id, params });
    } catch (e) {
      await failOrRetry(j, e instanceof Error ? e.message : String(e));
    }
  }
  if (!requests.length) return;
  const batch = await anthropic().messages.batches.create({ requests });
  await prisma.aiReviewJob.updateMany({ where: { id: { in: requests.map((r) => r.custom_id) } }, data: { status: 'BATCHED', batchId: batch.id } });
  await prisma.projectSubmission.updateMany({
    where: { id: { in: ready.filter((j) => requests.some((r) => r.custom_id === j.id)).map((j) => j.targetId) } },
    data: { aiStatus: 'RUNNING' },
  });
}

/** Tugagan batch natijalarini olib, ishlarni yakunlaydi (natijalar istalgan tartibda — custom_id bo'yicha). */
async function collectBatches() {
  const batchIds = [...new Set((await prisma.aiReviewJob.findMany({ where: { status: 'BATCHED' }, select: { batchId: true } })).map((j) => j.batchId!))];
  for (const id of batchIds) {
    const b = await anthropic().messages.batches.retrieve(id);
    if (b.processing_status !== 'ended') continue;
    for await (const r of await anthropic().messages.batches.results(id)) {
      const job = await prisma.aiReviewJob.findUnique({ where: { id: r.custom_id } });
      if (!job || job.status !== 'BATCHED') continue;
      if (r.result.type !== 'succeeded') {
        await failOrRetry(job, `batch: ${r.result.type}`);
        continue;
      }
      const msg = r.result.message;
      const usage = { input: msg.usage.input_tokens, output: msg.usage.output_tokens };
      const { criteria, truncated } = await projectParams(job.targetId);
      const review = parseReview(msg.content, msg.stop_reason, criteria);
      if (review) await saveProjectResult(job.id, job.targetId, review, truncated, usage, true);
      else {
        await addUsage(job.id, job.model, usage, true);
        // noto'g'ri javob — darhol to'g'ridan-to'g'ri qayta so'raymiz
        await finishJob(job.id, { status: 'PENDING', attempts: 1, nextRunAt: new Date(), batchId: null });
      }
    }
  }
}

let running = false;
/** Har daqiqada: batch yuborish/yig'ish, qayta urinish va uyga vazifa ishlari. */
export async function runAiWorker() {
  if (running) return;
  running = true;
  try {
    if (!aiEnabled()) {
      // Kalit yo'q: ishlar FAILED, ustoz qo'lda baholaydi
      const stuck = await prisma.aiReviewJob.findMany({ where: { status: { in: ['PENDING', 'BATCHED', 'RUNNING'] } } });
      for (const j of stuck) await failOrRetry({ ...j, attempts: MAX_AI_ATTEMPTS - 1 }, 'ANTHROPIC_API_KEY sozlanmagan');
      return;
    }
    await submitBatch();
    await collectBatches();
    const direct = await prisma.aiReviewJob.findMany({
      where: { status: 'PENDING', nextRunAt: { lte: new Date() }, OR: [{ kind: 'HOMEWORK' }, { attempts: { gt: 0 } }] },
      take: 10,
    });
    for (const j of direct) await runDirect(j);
  } finally {
    running = false;
  }
}
