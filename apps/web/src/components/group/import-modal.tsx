'use client';

import { useMutation } from '@tanstack/react-query';
import { Download } from 'lucide-react';
import { useState } from 'react';
import { currentMonth, formatDateOnly, formatPhone, formatSum, groupImportRange, pinMove, uz, type GroupDetail, type GroupImportResult, type GroupImportRow, type GroupPlan } from '@edex/shared';
import { api, downloadFile } from '@/lib/api';
import { confirmDialog, toast } from '../feedback';
import { FileButton } from '../lms/file-button';
import { useLms } from '../lms/use-lms';
import { SheetModal } from '../login-sheet';
import { Badge, Button, Field, Input, Modal, Select } from '../ui';

const t = uz.groupImport;
const tone = { NEW: 'green', ACCOUNT: 'amber', MEMBER: 'brand', SAME: 'slate' } as const;

/** EdEx Up'dan oldin boshlangan guruh: Excel → ko'rib chiqish → o'tish sanasi va hozirgi mavzu → login varaqasi */
export function GroupImportModal({ group: g, onClose, onDone }: { group: GroupDetail; onClose: () => void; onDone: () => void }) {
  const base = `/admin/groups/${g.id}/import`;
  const { min, max } = groupImportRange(g.startDate.slice(0, 10));
  const fixed = g.importedFrom?.slice(0, 10);
  const first = `${currentMonth()}-01`;
  const [date, setDate] = useState(fixed ?? (first < min ? min : first));
  const [rows, setRows] = useState<GroupImportRow[] | null>(null);
  const [topic, setTopic] = useState('');
  const [issued, setIssued] = useState<GroupImportResult['issued'] | null>(null);
  const plan = useLms<GroupPlan>(g.id, '/plan').data;

  const bad = rows?.filter((r) => r.error).length ?? 0;
  const ready = rows?.filter((r) => !r.error && r.kind !== 'SAME') ?? [];

  const save = useMutation({
    mutationFn: async () => {
      const res = await api.post<GroupImportResult>(base, { date, rows: ready.map((r) => r.data) });
      // o'quvchilar saqlandi: mavzu belgilanmasa ham parollar yo'qolmasin
      if (topic && plan && pinMove(plan, topic)) await api.put(`/groups/${g.id}/plan/current`, { itemId: topic }).catch(() => toast.error(t.topicFailed));
      return res;
    },
    onSuccess: (res) => {
      toast.success(t.done);
      onDone();
      if (res.issued.length) setIssued(res.issued);
      else onClose();
    },
    onError: toast.error,
  });

  async function submit() {
    if (await confirmDialog({ title: uz.common.confirmTitle, message: t.confirm(ready.length, formatDateOnly(date)), confirmLabel: uz.common.yes })) save.mutate();
  }

  if (issued) return <SheetModal title={g.name} people={[]} issued={issued.map((x) => ({ ...x, login: formatPhone(x.login) }))} onClose={onClose} />;

  return (
    <Modal wide title={t.title(g.name)} onClose={() => !save.isPending && onClose()}>
      <div className="space-y-4">
        <p className="text-sm text-ink-muted">{t.hint}</p>
        <div className="flex flex-wrap gap-2">
          <FileButton
            variant={rows ? 'secondary' : 'primary'}
            label={rows ? t.rechoose : t.choose}
            accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
            maxBytes={2 * 1024 * 1024}
            endpoint={`${base}/parse`}
            onDone={(r) => setRows(r as GroupImportRow[])}
          />
          <Button size="sm" variant="ghost" keepLabel onClick={() => downloadFile(`${base}/template.xlsx`, 'guruh-shablon.xlsx').catch(toast.error)}>
            <Download className="size-4" aria-hidden />
            {t.template}
          </Button>
        </div>

        {rows && (
          <>
            <div className="flex flex-wrap items-center gap-2 text-sm">
              <Badge tone="green">{t.ready(ready.length)}</Badge>
              {bad > 0 && <Badge tone="red">{t.bad(bad)}</Badge>}
              {bad > 0 && <span className="text-alert-600">{t.fix}</span>}
            </div>
            <ul className="max-h-[40dvh] divide-y divide-sand-100 overflow-y-auto rounded-xl px-3 text-sm ring-1 ring-sand-200">
              {[...rows].sort((a, b) => Number(!a.error) - Number(!b.error) || a.row - b.row).map((r) => (
                <ImportLine key={r.row} row={r} />
              ))}
            </ul>
            <Field label={t.from} hint={fixed ? t.fromFixed : t.fromHint}>
              <Input type="date" value={date} min={min} max={max} disabled={!!fixed} onChange={(e) => setDate(e.target.value)} />
            </Field>
            {!!plan?.nextDate && plan.items.length > 0 && (
              <Field label={t.topic} hint={t.topicHint(formatDateOnly(plan.nextDate))}>
                <Select value={topic} onChange={(e) => setTopic(e.target.value)}>
                  <option value="">{t.topicKeep}</option>
                  {plan.items.map((x, i) => (
                    <option key={x.id} value={x.id}>{`${i + 1}. ${x.title}`}</option>
                  ))}
                </Select>
              </Field>
            )}
          </>
        )}

        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose} disabled={save.isPending}>{uz.common.cancel}</Button>
          <Button onClick={submit} disabled={!ready.length || bad > 0 || !date || save.isPending}>{save.isPending ? uz.common.loading : t.save(ready.length)}</Button>
        </div>
      </div>
    </Modal>
  );
}

function ImportLine({ row: r }: { row: GroupImportRow }) {
  const d = r.data;
  // telefon xato yozilgan bo'lsa boshqa odamning akkaunti chiqadi
  const fileName = d ? `${d.firstName} ${d.lastName}`.trim() : '';
  const notes = d && !r.error
    ? [
        formatPhone(r.phone),
        d.joinedAt && formatDateOnly(d.joinedAt),
        d.discountPercent > 0 && `−${d.discountPercent}%`,
        d.debt > 0 && t.debt(formatSum(d.debt)),
        d.prepaid > 0 && t.prepaid(formatSum(d.prepaid)),
        d.coins > 0 && `${d.coins} coin`,
      ].filter(Boolean)
    : [r.phone].filter(Boolean);
  return (
    <li className="flex items-start justify-between gap-3 py-2.5">
      <div className="min-w-0">
        <p className="font-medium break-words">{r.name || t.row(r.row)}</p>
        <p className="text-xs break-words text-ink-muted">{notes.join(' · ')}</p>
        {d && !r.error && r.kind !== 'NEW' && fileName.toLowerCase() !== r.name.toLowerCase() && <p className="text-xs break-words text-amber-700">{t.otherName(fileName)}</p>}
        {r.error && <p className="text-xs break-words text-alert-600">{r.error}</p>}
      </div>
      <div className="flex shrink-0 flex-col items-end gap-1">
        {!r.error && r.kind && <Badge tone={tone[r.kind]}>{t.kind[r.kind]}</Badge>}
        <span className="text-xs text-ink-muted">{t.row(r.row)}</span>
      </div>
    </li>
  );
}
