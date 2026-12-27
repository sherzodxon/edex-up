'use client';

import { useState } from 'react';
import { uz } from '@edex/shared';
import type { RichContent } from '@edex/shared/exam';
import { api, downloadFile } from '@/lib/api';
import { FileButton } from '../lms/file-button';
import { Badge, Button, ErrorText, Modal, SelectRow } from '../ui';
import { RichView } from './rich';

const t = uz.exam;

type Row =
  | { row: number; ok: true; question: { content: RichContent; options: { content: RichContent; isCorrect: boolean }[] }; warnings: string[] }
  | { row: number; ok: false; error: string };

/**
 * Excel import: fayl → ko'rib chiqish (har qator xatosi bilan) → tanlanganlarni qo'shish.
 * Server commit'da har savolni qayta tekshiradi.
 */
export function ExcelImport({ commitUrl, onDone, onClose }: { commitUrl: string; onDone: (res: unknown) => void; onClose: () => void }) {
  const [rows, setRows] = useState<Row[] | null>(null);
  const [picked, setPicked] = useState<Set<number>>(new Set());
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);

  const okRows = rows?.filter((r): r is Extract<Row, { ok: true }> => r.ok) ?? [];
  const bad = rows ? rows.length - okRows.length : 0;

  async function commit() {
    setBusy(true);
    setError(undefined);
    try {
      const questions = okRows.filter((r) => picked.has(r.row)).map((r) => r.question);
      onDone(await api.post(commitUrl, { questions }));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal wide title={t.importExcel} onClose={onClose}>
      <div className="space-y-4">
        <div className="flex flex-wrap gap-2">
          <FileButton
            variant="primary"
            label={rows ? t.reupload : t.preview}
            accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
            maxBytes={5 * 1024 * 1024}
            endpoint="/teacher/exams/excel/preview"
            onDone={(r) => {
              const list = r as Row[];
              setRows(list);
              setPicked(new Set(list.filter((x) => x.ok).map((x) => x.row)));
            }}
          />
          <Button size="sm" variant="ghost" onClick={() => downloadFile('/teacher/bank/excel/template', 'savollar-shablon.xlsx').catch((e) => setError(e.message))}>
            {t.template}
          </Button>
        </div>

        {rows && (
          <>
            <div className="flex flex-wrap gap-2 text-sm">
              <Badge tone="green">{t.addSelected(okRows.length)}</Badge>
              {bad > 0 && <Badge tone="red">{t.importErrors(bad)}</Badge>}
            </div>
            <ul className="-mx-1 max-h-[50dvh] space-y-2 overflow-y-auto p-1">
              {rows.map((r) =>
                r.ok ? (
                  <li key={r.row}>
                    <SelectRow
                      selected={picked.has(r.row)}
                      onToggle={() =>
                        setPicked((p) => {
                          const n = new Set(p);
                          if (n.has(r.row)) n.delete(r.row);
                          else n.add(r.row);
                          return n;
                        })
                      }
                      right={<span className="shrink-0 text-xs text-sand-500">{`${t.row} ${r.row}`}</span>}
                    >
                      <RichView content={r.question.content} className="truncate" />
                    </SelectRow>
                    {r.warnings.map((w) => (
                      <p key={w} className="px-3 pt-1 text-xs text-amber-700">
                        {w}
                      </p>
                    ))}
                  </li>
                ) : (
                  <li key={r.row} className="rounded-xl bg-alert-50 px-3 py-2 text-sm text-alert-600">
                    {`${t.row} ${r.row}: ${r.error}`}
                  </li>
                ),
              )}
            </ul>
          </>
        )}

        <ErrorText>{error}</ErrorText>
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose}>
            {uz.common.cancel}
          </Button>
          <Button disabled={busy || !picked.size} onClick={commit}>
            {t.importRows(picked.size)}
          </Button>
        </div>
      </div>
    </Modal>
  );
}
