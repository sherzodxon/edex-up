/** Express ilova (listen va fon ishlarisiz) — testlar shu faylni ishlatadi. */
import { env } from './env';
import cookieParser from 'cookie-parser';
import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import { uz } from '@edex/shared';
import { errorHandler } from './lib/http';
import { adminGate, adminNeeds, requireAuth, requireRole } from './middleware/auth';
import { adminRouter } from './routes/admin';
import { authRouter } from './routes/auth';
import { chatRouter } from './routes/chat';
import { adminExamsRouter } from './routes/exams/admin';
import { bankRouter } from './routes/exams/bank';
import { studentExamsRouter } from './routes/exams/student';
import { teacherExamsRouter } from './routes/exams/teacher';
import { faceRouter } from './routes/face';
import { foundationRouter, personalFoundationRouter } from './routes/foundation';
import { meRouter } from './routes/me';
import { checkinRouter } from './routes/checkin';
import { lmsRouter } from './routes/lms';
import { applyRouter } from './routes/apply';
import { mediaRouter } from './routes/media';
import { staffTasksRouter } from './routes/staff-tasks';
import { studentRouter } from './routes/student';
import { teacherRouter } from './routes/teacher';
import { telegramRouter } from './routes/telegram';

export const app = express();
if (env.isProd) app.set('trust proxy', 1);

app.use(helmet());
// Dev: istalgan lokal origin (Expo web, boshqa portlar). Prod: faqat WEB_URL.
app.use(cors({ origin: env.isProd ? env.WEB_URL : true, credentials: true }));
app.use(express.json({ limit: '1mb' }));
app.use(cookieParser());

app.get('/health', (_req, res) => {
  res.json({ ok: true });
});
app.use('/auth', authRouter);
app.use('/admin', requireAuth, requireRole('ADMIN'), adminGate);
app.use('/admin/exams', adminExamsRouter);
app.use('/teacher/exams', requireAuth, requireRole('TEACHER', 'ADMIN'), adminNeeds('EXAMS'), teacherExamsRouter);
app.use('/teacher/bank', requireAuth, requireRole('TEACHER'), bankRouter);
app.use('/student/exams', requireAuth, requireRole('STUDENT'), studentExamsRouter);
app.use('/admin', adminRouter);
app.use('/teacher', requireAuth, requireRole('TEACHER'), teacherRouter);
app.use('/student/foundation', requireAuth, requireRole('STUDENT'), personalFoundationRouter);
app.use('/student', requireAuth, requireRole('STUDENT'), studentRouter);
app.use('/checkin', requireAuth, requireRole('TEACHER', 'STUDENT'), checkinRouter);
app.use('/tasks', requireAuth, requireRole('TEACHER', 'ADMIN'), staffTasksRouter);
app.use('/foundation', requireAuth, requireRole('TEACHER', 'ADMIN'), adminNeeds('EXAMS'), foundationRouter);
app.use('/groups/:gid', requireAuth, adminNeeds('STUDY'), lmsRouter);
app.use('/apply', applyRouter);
app.use('/media', mediaRouter);
app.use('/face', faceRouter);
app.use('/telegram', telegramRouter);
app.use('/me', requireAuth, meRouter);
app.use('/chats', requireAuth, adminNeeds('CHAT'), chatRouter);
app.use((_req, res) => {
  res.status(404).json({ error: uz.errors.notFound });
});
app.use(errorHandler);
