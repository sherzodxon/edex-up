import { env } from './env';
import { app } from './app';
import { alertError } from './lib/alert';
import { startExamJobs } from './services/exams/jobs';
import { startFacePullJob } from './services/face/events';
import { startReminderJob } from './services/notify/reminders';

app.listen(env.PORT, () => console.log(`API: http://localhost:${env.PORT}`));
startReminderJob();
startExamJobs();
startFacePullJob();
process.on('unhandledRejection', (e) => alertError('unhandledRejection', e));
