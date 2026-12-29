import { env } from './env';
import { app } from './app';
import { alertError } from './lib/alert';
import { startExamJobs } from './services/exams/jobs';
import { startFacePullJob } from './services/face/events';
import { startReminderJob } from './services/notify/reminders';
import { botEnabled } from './services/telegram/api';
import { startTelegramCleanup } from './services/telegram/bot';
import { startParentJobs } from './services/telegram/parents';
import { setupBot } from './services/telegram/setup';

app.listen(env.PORT, () => console.log(`API: http://localhost:${env.PORT}`));
startReminderJob();
startExamJobs();
startFacePullJob();
startTelegramCleanup();
startParentJobs();
if (env.isProd && botEnabled()) {
  setupBot()
    .then((url) => console.log(`Telegram webhook: ${url}`))
    .catch((e) => alertError('telegram setup', e));
}
process.on('unhandledRejection', (e) => alertError('unhandledRejection', e));
