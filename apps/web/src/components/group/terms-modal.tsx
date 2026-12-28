'use client';

import { BadgePercent, HeartHandshake, type LucideIcon, Wallet } from 'lucide-react';
import { useState } from 'react';
import { uz, type Person } from '@edex/shared';
import { api } from '@/lib/api';
import { fullName } from '@/lib/options';
import { toast } from '../feedback';
import { Button, cx, ErrorText, Field, Input, Modal, Toggle } from '../ui';

const tt = uz.terms;

type Mode = 'none' | 'discount' | 'exempt';

/** Imtiyoz: oddiy / chegirma / to'lovdan ozod + shu o'quvchi uchun alohida ustoz ulushi. */
export function TermsModal({ groupId, member, onClose, onDone }: { groupId: string; member: { student: Person; discountPercent: number; teacherPercent: number | null }; onClose: () => void; onDone: () => void }) {
  const [mode, setMode] = useState<Mode>(member.discountPercent >= 100 ? 'exempt' : member.discountPercent > 0 ? 'discount' : 'none');
  const [discount, setDiscount] = useState(String(member.discountPercent > 0 && member.discountPercent < 100 ? member.discountPercent : 10));
  const [own, setOwn] = useState(member.teacherPercent !== null);
  const [share, setShare] = useState(String(member.teacherPercent ?? ''));
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);
  const pct = (v: string) => Number.isInteger(Number(v)) && Number(v) >= 0 && Number(v) <= 100 && v.trim() !== '';
  const badDiscount = mode === 'discount' && (!pct(discount) || Number(discount) === 0 || Number(discount) >= 100);
  const badShare = own && !pct(share);
  const options: { v: Mode; label: string; hint: string; icon: LucideIcon }[] = [
    { v: 'none', label: tt.none, hint: tt.noneHint, icon: Wallet },
    { v: 'discount', label: tt.discount, hint: tt.discountHint, icon: BadgePercent },
    { v: 'exempt', label: tt.exempt, hint: tt.exemptHint, icon: HeartHandshake },
  ];
  async function save() {
    if (badDiscount || badShare) return setError(uz.errors.validation);
    setBusy(true);
    setError(undefined);
    try {
      await api.patch(`/admin/groups/${groupId}/students/${member.student.id}`, { discountPercent: mode === 'none' ? 0 : mode === 'exempt' ? 100 : Number(discount), teacherPercent: own ? Number(share) : null });
      toast.success(uz.common.saved);
      onDone();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <Modal title={`${tt.title}: ${fullName(member.student)}`} onClose={onClose}>
      <div className="space-y-4">
        <div className="grid gap-2 sm:grid-cols-3" role="radiogroup" aria-label={tt.title}>
          {options.map((o) => (
            <button
              key={o.v}
              type="button"
              role="radio"
              aria-checked={mode === o.v}
              onClick={() => setMode(o.v)}
              className={cx(
                'flex flex-col items-start gap-1.5 rounded-xl p-3 text-left ring-1 transition-colors',
                mode === o.v ? 'bg-brand-50 ring-2 ring-brand-500' : 'bg-white ring-sand-200 hover:bg-sand-50',
              )}
            >
              <o.icon className={cx('size-5', mode === o.v ? 'text-brand-600' : 'text-ink-muted')} aria-hidden />
              <span className="text-sm font-semibold">{o.label}</span>
              <span className="text-xs text-ink-muted">{o.hint}</span>
            </button>
          ))}
        </div>
        {mode === 'discount' && (
          <Field label={tt.percent} invalid={!!error && badDiscount}>
            <Input type="number" min={1} max={99} value={discount} onChange={(e) => setDiscount(e.target.value)} className="w-32" />
          </Field>
        )}
        <Toggle label={tt.ownShare} description={tt.ownShareHint} checked={own} onChange={setOwn} />
        {own && (
          <Field label={tt.share} invalid={!!error && badShare}>
            <Input type="number" min={0} max={100} value={share} onChange={(e) => setShare(e.target.value)} className="w-32" />
          </Field>
        )}
        <p className="rounded-xl bg-sand-100 p-3 text-xs text-ink-muted">{tt.applyNote}</p>
        <ErrorText>{error}</ErrorText>
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose}>
            {uz.common.cancel}
          </Button>
          <Button onClick={save} disabled={busy}>
            {busy ? uz.common.loading : uz.common.save}
          </Button>
        </div>
      </div>
    </Modal>
  );
}
