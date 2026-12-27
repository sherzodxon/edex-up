'use client';

import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { ChevronLeft, ChevronRight, Download, FileSpreadsheet, Library, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { toQuery, uz, type Paginated } from '@edex/shared';
import { api, downloadFile } from '@/lib/api';
import type { BankRow } from '@/components/exam/bank-picker';
import { ExcelImport } from '@/components/exam/excel-import';
import { RichView } from '@/components/exam/rich';
import { BackLink, Button, Card, cx, EmptyState, ErrorText, Input, PageHeader, Skeleton } from '@/components/ui';
import { ask } from '@/components/feedback';

const t = uz.exam;
const PAGE = 20;

export default function BankPage() {
  const [q, setQ] = useState('');
  const [page, setPage] = useState(1);
  const [importing, setImporting] = useState(false);
  const [error, setError] = useState<string>();
  const list = useQuery({
    queryKey: ['/teacher/bank', { q, page }],
    queryFn: () => api.get<Paginated<BankRow>>(`/teacher/bank${toQuery({ q, page, pageSize: PAGE })}`),
    placeholderData: keepPreviousData,
  });
  const pages = list.data ? Math.max(1, Math.ceil(list.data.total / PAGE)) : 1;
  const fail = (e: Error) => setError(e.message);

  return (
    <>
      <BackLink href="/teacher/exams" label={t.titles} />
      <PageHeader
        title={t.bank}
        actions={
          <>
            <Button variant="ghost" onClick={() => downloadFile('/teacher/bank/excel/export', 'savollar-banki.xlsx').catch(fail)}>
              <Download className="size-4" aria-hidden />
              {t.exportExcel}
            </Button>
            <Button onClick={() => setImporting(true)}><FileSpreadsheet className="size-4" aria-hidden />{t.importExcel}</Button>
          </>
        }
      />
      <Input
        className="mb-3 sm:max-w-xs"
        placeholder={uz.common.search}
        value={q}
        onChange={(e) => {
          setQ(e.target.value);
          setPage(1);
        }}
      />
      <ErrorText>{error ?? list.error?.message}</ErrorText>
      {list.isLoading && <Skeleton />}
      {list.data?.items.length === 0 && <EmptyState icon={Library} text={t.bankEmpty} />}
      <div className="space-y-2">
        {list.data?.items.map((b) => (
          <Card key={b.id} className="space-y-2">
            <div className="flex items-start gap-2">
              <RichView content={b.content} className="min-w-0 flex-1 text-sm" />
              <Button
                size="sm"
                variant="ghost"
                className="size-8 shrink-0 px-0 text-alert-600"
                aria-label={uz.common.delete}
                onClick={() => ask(uz.common.confirmDelete, () => api.delete(`/teacher/bank/${b.id}`).then(() => list.refetch()).catch(fail))}
              >
                <Trash2 className="size-4" aria-hidden />
              </Button>
            </div>
            <ul className="grid gap-1.5 sm:grid-cols-2">
              {b.options.map((o, j) => (
                <li key={j} className={cx('flex gap-2 rounded-xl px-3 py-1.5 text-sm ring-1', o.isCorrect ? 'bg-brand-50 ring-brand-500' : 'ring-sand-200')}>
                  <span className="font-semibold text-sand-500">{'ABCD'[j]}</span>
                  <RichView content={o.content} />
                </li>
              ))}
            </ul>
          </Card>
        ))}
      </div>
      {list.data && list.data.total > PAGE && (
        <div className="mt-3 flex items-center justify-between text-sm text-sand-500">
          <span>{uz.common.pageOf(page, pages, list.data.total)}</span>
          <div className="flex gap-2">
            <Button size="sm" variant="secondary" disabled={page <= 1} onClick={() => setPage(page - 1)}>
              <ChevronLeft className="size-4" aria-hidden />
              {uz.common.prev}
            </Button>
            <Button size="sm" variant="secondary" disabled={page >= pages} onClick={() => setPage(page + 1)}>
              {uz.common.next}
              <ChevronRight className="size-4" aria-hidden />
            </Button>
          </div>
        </div>
      )}
      {importing && (
        <ExcelImport
          commitUrl="/teacher/bank/import"
          onClose={() => setImporting(false)}
          onDone={() => {
            setImporting(false);
            list.refetch();
          }}
        />
      )}
    </>
  );
}
