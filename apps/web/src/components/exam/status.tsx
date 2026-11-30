'use client';

import { uz, type ExamStatus } from '@edex/shared';
import { Badge } from '../ui';

const TONE: Record<ExamStatus, 'slate' | 'amber' | 'brand' | 'green' | 'red'> = {
  NOT_CREATED: 'red',
  DRAFT: 'amber',
  SCHEDULED: 'brand',
  ACTIVE: 'green',
  GRADING: 'amber',
  FINISHED: 'slate',
};

export const ExamStatusBadge = ({ status }: { status: ExamStatus }) => <Badge tone={TONE[status]}>{uz.exam.status[status]}</Badge>;

export const pct = (v: number | null | undefined) => (v === null || v === undefined ? uz.common.none : `${v}%`);
