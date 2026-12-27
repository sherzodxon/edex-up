'use client';

import { useQuery } from '@tanstack/react-query';
import { Printer, ReceiptText } from 'lucide-react';
import { useState } from 'react';
import { createPortal } from 'react-dom';
import { formatDateTimeTashkent, formatSum, uz, type PaymentReceipt } from '@edex/shared';
import { api } from '@/lib/api';
import { printSheet } from '@/lib/print';
import { Button, ErrorText, Modal, Skeleton } from './ui';

const t = uz.receipt;
const f = uz.finance;

export function ReceiptButton({ onClick }: { onClick: () => void }) {
  return (
    <Button size="sm" variant="secondary" onClick={onClick}>
      <ReceiptText className="size-3.5" aria-hidden />
      {t.button}
    </Button>
  );
}

/** To'lov cheki: oynada ko'rinadi, chop etilganda sahifadan faqat chek chiqadi. */
export function ReceiptModal({ paymentId, onClose }: { paymentId: string; onClose: () => void }) {
  // har ochilganda yangidan olinadi: balans o'zgargan bo'lishi mumkin
  const q = useQuery({ queryKey: ['receipt', paymentId], queryFn: () => api.get<PaymentReceipt>(`/admin/finance/payments/${paymentId}/receipt`), gcTime: 0 });
  const [at] = useState(() => formatDateTimeTashkent(new Date()));
  const r = q.data;
  return (
    <Modal title={r ? t.title(r.number) : t.button} onClose={onClose}>
      <ErrorText>{q.error?.message}</ErrorText>
      {q.isLoading && <Skeleton kind="text" />}
      {r && (
        <>
          <div className="mx-auto max-w-xs rounded-xl p-4 ring-1 ring-sand-200">
            <Receipt r={r} at={at} />
          </div>
          {createPortal(
            <div id="print-sheet" className="receipt">
              <div className="max-w-[72mm]">
                <Receipt r={r} at={at} />
              </div>
            </div>,
            document.body,
          )}
        </>
      )}
      <div className="mt-4 flex justify-end gap-2">
        <Button variant="secondary" onClick={onClose}>
          {uz.common.close}
        </Button>
        {r && (
          <Button keepLabel onClick={() => printSheet(`${t.title(r.number)} ${r.studentName}`)}>
            <Printer className="size-4" aria-hidden />
            {t.print}
          </Button>
        )}
      </div>
    </Modal>
  );
}

/** Oq-qora: termoprinterda ham o'qiladi */
function Receipt({ r, at }: { r: PaymentReceipt; at: string }) {
  const rows: [string, string | null][] = [
    [f.paidAt, formatDateTimeTashkent(r.paidAt)],
    [f.student, r.studentName],
    [f.group, r.groupName],
    [f.method, uz.paymentMethod[r.method]],
    [f.note, r.note],
    [t.received, r.receivedBy],
  ];
  return (
    <div className="text-xs text-black">
      <div className="border-b border-dashed border-black/50 pb-2 text-center">
        <p className="text-base font-semibold">EdEx Academy</p>
        <p>{t.title(r.number)}</p>
      </div>
      <dl className="space-y-1 py-2">
        {rows.map(
          ([label, value]) =>
            value && (
              <div key={label} className="flex justify-between gap-3">
                <dt className="shrink-0">{label}</dt>
                <dd className="min-w-0 text-right font-medium break-words">{value}</dd>
              </div>
            ),
        )}
      </dl>
      <div className="flex items-baseline justify-between gap-3 border-y border-dashed border-black/50 py-2 font-semibold">
        <span>{f.total}</span>
        <span className="text-lg">{formatSum(r.amount)}</span>
      </div>
      {r.balance !== null && (
        <div className="pt-2">
          <div className="flex justify-between gap-3 font-medium">
            <span>{r.balance < 0 ? f.debt : r.balance > 0 ? t.advance : f.noDebt}</span>
            {r.balance !== 0 && <span>{formatSum(Math.abs(r.balance))}</span>}
          </div>
          <p className="text-[10px]">{t.balanceAt(at)}</p>
        </div>
      )}
      <p className="pt-3 text-center font-medium">{t.thanks}</p>
      <p className="pt-1 text-center text-[10px]">{t.notFiscal}</p>
    </div>
  );
}
