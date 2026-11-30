import type { ExamStatus } from '@edex/shared';

export const STATUS_TONE: Record<ExamStatus, 'brand' | 'alert' | 'amber' | 'muted'> = {
  NOT_CREATED: 'alert',
  DRAFT: 'amber',
  SCHEDULED: 'brand',
  ACTIVE: 'brand',
  GRADING: 'amber',
  FINISHED: 'muted',
};
