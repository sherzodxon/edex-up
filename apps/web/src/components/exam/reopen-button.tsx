import { Lock, RotateCcw } from 'lucide-react';
import { MAX_REOPENS, reopenError, uz } from '@edex/shared';
import { useAuth } from '@/lib/auth';
import { Button } from '../ui';

const t = uz.exam;

/** Qoidabuzarlik bilan yopilgan testni qayta ochish: ustoz — birinchisini, keyingisini admin (`reopenError`). */
export function ReopenButton({ used, adminOnly, onClick }: { used: number; adminOnly?: boolean; onClick: () => void }) {
  const { user } = useAuth();
  const err = reopenError(used, user?.role ?? '') ?? (adminOnly && user?.role !== 'ADMIN' ? 'adminOnly' : null);
  return (
    <span className="inline-flex flex-col items-end gap-1">
      {err ? (
        <span className="inline-flex items-center gap-1 text-xs text-ink-muted" title={err === 'limit' ? t.reopenLimit(MAX_REOPENS) : t.reopenAdminOnly}>
          <Lock className="size-3.5" aria-hidden />
          {err === 'limit' ? t.retakeNotEligible : t.reopenWait}
        </span>
      ) : (
        <Button size="sm" variant="secondary" keepLabel onClick={onClick}>
          <RotateCcw className="size-3.5" aria-hidden />
          {t.grantRetake}
        </Button>
      )}
      {used > 0 && <span className="text-xs text-ink-muted">{t.reopenUsed(used, MAX_REOPENS)}</span>}
    </span>
  );
}
