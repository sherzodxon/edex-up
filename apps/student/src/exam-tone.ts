import type { ExamStatus } from '@edex/shared';

export const TONE: Record<ExamStatus, 'brand' | 'amber' | 'muted' | 'alert'> = {
  NOT_CREATED: 'muted',
  DRAFT: 'muted',
  SCHEDULED: 'amber',
  ACTIVE: 'brand',
  GRADING: 'amber',
  FINISHED: 'muted',
};
