'use client';

import { BotMessageSquare, CalendarCheck, ChevronDown, Code2, ListChecks, ShieldAlert, ShieldCheck, ExternalLink, FileArchive, Flag, GitBranch, PenTool, Image as ImageIcon, Link2, Sparkles, Trash2, Type, UserCheck, type LucideIcon } from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import {
  ApiError,
  ASSIGNMENT_CHECKS,
  assignmentCreateSchema,
  assignmentUpdateSchema,
  formatBytes,
  formatDateOnly,
  formatDateTimeTashkent,
  isoToTashkentLocal,
  MAX_SUBMISSION_IMAGES,
  SUBMISSION_FORMATS,
  submissionsClosed,
  tashkentLocalToIso,
  toDateInput,
  uz,
  type Assignment,
  type AssignmentCheck,
  type MySubmission,
  type SubmissionFormat,
  type ValidationReport,
} from '@edex/shared';
import { api, openDownload } from '@/lib/api';
import { ask, toast } from '../feedback';
import { Badge, Button, cx, ErrorText, Field, Input, Modal, SelectRow, Textarea, Toggle } from '../ui';
import { FileButton } from './file-button';
import { AiQuotaNote } from '../ai-quota';
import { AiLoader, Rise, useTyped } from '../ai-motion';

const t = uz.task;
const l = uz.lms;
const MB = 1024 * 1024;

export const CHECK_ICON: Record<AssignmentCheck, LucideIcon> = { IN_CLASS: CalendarCheck, MANUAL: UserCheck, AI: BotMessageSquare };
export const FORMAT_ICON: Record<SubmissionFormat, LucideIcon> = { ZIP: FileArchive, GITHUB: GitBranch, LINK: Link2, IMAGE: ImageIcon, TEXT: Type, FLAG: Flag };

/** Faqat kompyuter kurslariga kerak formatlar */
const CODE_FORMATS: SubmissionFormat[] = ['ZIP', 'GITHUB', 'FLAG'];

// ---------- Ustoz: vazifa formasi ----------
type Draft = { title: string; description: string; checkMode: AssignmentCheck; formats: SubmissionFormat[]; dueAt: string; acceptLate: boolean; checkDate: string; maxAttempts: string; maxSizeMb: string; links: { url: string; title: string }[]; requiredFiles: string; flag: string; criteria: { name: string; description: string; maxPoints: string }[] };

/** `copyOf` — shu vazifa sozlamalari bilan yangisi (muddat va flag ko'chmaydi) */
export function AssignmentForm({ base, language, editing, copyOf, onClose, onSaved }: { base: string; language: boolean; editing: Assignment | null; copyOf?: Assignment | null; onClose: () => void; onSaved: () => void }) {
  const from = editing ?? copyOf;
  const [d, setD] = useState<Draft>(
    from
      ? {
          title: from.title,
          description: from.description ?? '',
          checkMode: from.checkMode,
          formats: from.formats,
          dueAt: editing ? isoToTashkentLocal(editing.dueAt) : '',
          // muddatsiz yopilgan vazifadan nusxa darhol yopiq bo'lib qolmasin
          acceptLate: from.acceptLate || (!editing && !from.dueAt),
          checkDate: editing ? toDateInput(editing.checkDate) : '',
          links: from.attachments.filter((x) => x.url).map((x) => ({ url: x.url!, title: x.title ?? '' })),
          requiredFiles: from.requiredFiles.join(', '),
          flag: '',
          criteria: from.criteria.map((c) => ({ name: c.name, description: c.description ?? '', maxPoints: String(c.maxPoints) })),
          maxAttempts: String(from.maxAttempts),
          maxSizeMb: String(from.maxSizeMb),
        }
      : { title: '', description: '', checkMode: 'MANUAL', formats: language ? ['TEXT', 'IMAGE'] : ['ZIP'], dueAt: '', acceptLate: true, checkDate: '', maxAttempts: '2', maxSizeMb: '10', links: [], requiredFiles: '', flag: '', criteria: [] },
  );
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);
  const inClass = d.checkMode === 'IN_CLASS';
  // yopiq bo'limdagi xato ko'rinmay qolmasin
  const [more, setMore] = useState(d.links.length > 0 || !!d.requiredFiles);
  const showMore = more || !!(errors.links || errors.maxAttempts || errors.maxSizeMb || errors.requiredFiles);
  const next = useQuery({ queryKey: [`${base}/next-lesson`], queryFn: () => api.get<{ startsAt: string | null }>(`${base}/next-lesson`) }).data?.startsAt;
  // yangi vazifada muddat o'zi qo'yiladi: keyingi dars boshlanishi (ustoz o'zgartirsa — tegilmaydi)
  const [dueTouched, setDueTouched] = useState(!!editing);
  const dueAt = dueTouched || !next ? d.dueAt : isoToTashkentLocal(next);
  const setDue = (v: string) => {
    setDueTouched(true);
    setD({ ...d, dueAt: v });
  };
  const toggle = (f: SubmissionFormat) => setD({ ...d, formats: d.formats.includes(f) ? d.formats.filter((x) => x !== f) : [...d.formats, f] });

  async function save() {
    const payload = {
      title: d.title,
      description: d.description.trim() || null,
      checkMode: d.checkMode,
      formats: inClass ? [] : d.formats,
      dueAt: dueAt && !inClass ? tashkentLocalToIso(dueAt) : null,
      acceptLate: d.acceptLate || (!editing && !dueAt),
      checkDate: inClass && d.checkDate ? d.checkDate : null,
      maxAttempts: Number(d.maxAttempts),
      maxSizeMb: Number(d.maxSizeMb),
      requiredFiles: d.requiredFiles.split(',').map((x) => x.trim()).filter(Boolean),
      // bo'sh — o'zgarmaydi (xeshi saqlangan)
      ...(!inClass && d.formats.includes('FLAG') && d.flag.trim() && { flag: d.flag.trim() }),
      criteria: d.checkMode === 'AI' ? d.criteria.filter((c) => c.name.trim()).map((c) => ({ name: c.name.trim(), description: c.description.trim() || null, maxPoints: Number(c.maxPoints) })) : [],
      links: d.links.filter((x) => x.url.trim()).map((x) => ({ url: x.url.trim(), title: x.title.trim() || null })),
    };
    const parsed = (editing ? assignmentUpdateSchema : assignmentCreateSchema).safeParse(payload);
    if (!parsed.success) {
      setErrors(Object.fromEntries(Object.entries(parsed.error.flatten().fieldErrors).map(([k, v]) => [k, v?.[0] ?? ''])));
      return;
    }
    setErrors({});
    setBusy(true);
    setError(undefined);
    try {
      await (editing ? api.patch(`${base}/${editing.id}`, parsed.data) : api.post(base, parsed.data));
      toast.success(uz.common.saved);
      onSaved();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : uz.errors.unknown);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal title={editing ? uz.common.edit : l.newAssignment} onClose={onClose} wide>
      <div className="grid gap-4 md:grid-cols-2">
        <div className="space-y-3">
          <Field label={l.assignmentTitle} error={errors.title}>
            <Input value={d.title} onChange={(e) => setD({ ...d, title: e.target.value })} />
          </Field>
          <Field label={l.description} hint={inClass ? t.checkHint.IN_CLASS : undefined}>
            <Textarea rows={6} value={d.description} onChange={(e) => setD({ ...d, description: e.target.value })} />
          </Field>
        </div>
        <div className="space-y-3">
          <div className="space-y-1.5" role="radiogroup" aria-label={t.checkMode}>
            <div className="text-sm font-medium text-ink-soft">{t.checkMode}</div>
            {ASSIGNMENT_CHECKS.map((m) => {
              const Icon = CHECK_ICON[m];
              const on = d.checkMode === m;
              return (
                <button
                  key={m}
                  type="button"
                  role="radio"
                  aria-checked={on}
                  onClick={() => setD({ ...d, checkMode: m })}
                  className={cx('flex w-full items-start gap-3 rounded-xl p-3 text-left ring-1 transition-colors', on ? 'bg-brand-50 ring-2 ring-brand-500' : 'bg-white ring-sand-200 hover:bg-sand-50')}
                >
                  <Icon className={cx('mt-0.5 size-5 shrink-0', on ? 'text-brand-600' : 'text-ink-muted')} aria-hidden />
                  <span>
                    <span className="block text-sm font-semibold">{t.check[m]}</span>
                    <span className="block text-xs text-ink-muted">{t.checkHint[m]}</span>
                  </span>
                </button>
              );
            })}
          </div>
          {inClass ? (
            <Field label={t.checkDate} hint={t.checkDateHint}>
              <Input type="date" value={d.checkDate} onChange={(e) => setD({ ...d, checkDate: e.target.value })} />
            </Field>
          ) : (
            <>
              <Field label={t.formats} hint={t.formatsHint} error={errors.formats}>
                <span className="grid grid-cols-2 gap-1.5">
                  {SUBMISSION_FORMATS.filter((f) => !language || !CODE_FORMATS.includes(f) || from?.formats.includes(f)).map((f) => (
                    <SelectRow key={f} selected={d.formats.includes(f)} onToggle={() => toggle(f)}>
                      {t.format[f]}
                    </SelectRow>
                  ))}
                </span>
              </Field>
              <Field label={l.dueAt}>
                <Input type="datetime-local" value={dueAt} onChange={(e) => setDue(e.target.value)} />
              </Field>
              <div className="space-y-1.5 text-xs text-ink-muted">
                {next && (
                  <>
                    <p>{t.nextLesson(formatDateTimeTashkent(next))}</p>
                    <div className="flex flex-wrap gap-1.5">
                      {([0, 1, 3, 24] as const).map((h) => {
                        const at = new Date(new Date(next).getTime() - h * 3600_000);
                        const local = isoToTashkentLocal(at.toISOString());
                        return (
                          <Button key={h} size="sm" variant={dueAt === local ? 'primary' : 'secondary'} aria-pressed={dueAt === local} disabled={at <= new Date()} onClick={() => setDue(local)}>
                            {t.beforeLesson[h]}
                          </Button>
                        );
                      })}
                    </div>
                  </>
                )}
                <p>{t.dueHint}</p>
              </div>
              {(dueAt || editing) && <Toggle checked={d.acceptLate} onChange={(v) => setD({ ...d, acceptLate: v })} label={t.acceptLate} description={t.acceptLateHint} />}
              {d.checkMode === 'AI' && (
                <Field label={t.criteria} hint={t.criteriaHint} error={errors.criteria}>
                  <span className="space-y-2">
                    {!d.criteria.length && (
                      <span className="flex flex-wrap items-center gap-1.5">
                        <span className="text-xs text-ink-muted">{t.criteriaPreset}:</span>
                        {t.criteriaPresets.map((p) => (
                          <Button key={p.name} size="sm" variant="secondary" onClick={() => setD({ ...d, criteria: p.items.map(([name, description, max]) => ({ name, description, maxPoints: String(max) })) })}>
                            {p.name}
                          </Button>
                        ))}
                      </span>
                    )}
                    {d.criteria.map((c, i) => {
                      const set = (patch: Partial<Draft['criteria'][number]>) => setD({ ...d, criteria: d.criteria.map((y, j) => (j === i ? { ...y, ...patch } : y)) });
                      return (
                        <span key={i} className="grid grid-cols-[1fr_5rem_auto] gap-2 rounded-xl bg-sand-50 p-2 ring-1 ring-sand-200">
                          <Input placeholder={t.criterionName} value={c.name} onChange={(e) => set({ name: e.target.value })} aria-label={t.criterionName} />
                          <Input type="number" min={1} max={100} value={c.maxPoints} onChange={(e) => set({ maxPoints: e.target.value })} aria-label={t.criterionMax} title={t.criterionMax} />
                          <Button variant="ghost" className="px-3" aria-label={uz.common.delete} onClick={() => setD({ ...d, criteria: d.criteria.filter((_, j) => j !== i) })}>
                            <Trash2 className="size-4" aria-hidden />
                          </Button>
                          <Input className="col-span-3" placeholder={t.criterionDesc} value={c.description} onChange={(e) => set({ description: e.target.value })} aria-label={t.criterionDesc} />
                        </span>
                      );
                    })}
                    {d.criteria.length < 20 && (
                      <Button size="sm" variant="secondary" onClick={() => setD({ ...d, criteria: [...d.criteria, { name: '', description: '', maxPoints: '10' }] })}>
                        <ListChecks className="size-3.5" aria-hidden />
                        {t.addCriterion}
                      </Button>
                    )}
                  </span>
                </Field>
              )}
              {d.formats.includes('FLAG') && (
                <Field label={t.flag} hint={editing?.hasFlag ? t.flagSet : t.flagHint} error={errors.flag}>
                  <Input className="font-mono" placeholder={t.flagPlaceholder} value={d.flag} onChange={(e) => setD({ ...d, flag: e.target.value })} autoComplete="off" />
                </Field>
              )}
            </>
          )}
          <div className="rounded-2xl ring-1 ring-sand-200">
            <button type="button" aria-expanded={showMore} onClick={() => setMore(!showMore)} className="flex w-full items-center gap-3 rounded-2xl px-4 py-3 text-left transition hover:bg-sand-50">
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-semibold">{t.moreSettings}</span>
                <span className="block text-xs text-ink-muted">{t.moreSettingsHint}</span>
              </span>
              <ChevronDown className={cx('size-4 shrink-0 text-ink-muted transition-transform', showMore && 'rotate-180')} aria-hidden />
            </button>
            {showMore && (
              <div className="space-y-3 px-4 pb-4">
                <Field label={t.materials} hint={t.materialsHint} error={errors.links}>
                  <span className="space-y-2">
                    {d.links.map((x, i) => {
                      const set = (patch: Partial<Draft['links'][number]>) => setD({ ...d, links: d.links.map((y, j) => (j === i ? { ...y, ...patch } : y)) });
                      return (
                        <span key={i} className="grid grid-cols-[1fr_8rem_auto] gap-2">
                          <Input placeholder="https://figma.com/…" value={x.url} onChange={(e) => set({ url: e.target.value })} aria-label={t.format.LINK} />
                          <Input placeholder={t.linkTitle} value={x.title} onChange={(e) => set({ title: e.target.value })} aria-label={t.linkTitle} />
                          <Button variant="ghost" className="px-3" aria-label={uz.common.delete} onClick={() => setD({ ...d, links: d.links.filter((_, j) => j !== i) })}>
                            <Trash2 className="size-4" aria-hidden />
                          </Button>
                        </span>
                      );
                    })}
                    {d.links.length < 10 && (
                      <Button size="sm" variant="secondary" onClick={() => setD({ ...d, links: [...d.links, { url: '', title: '' }] })}>
                        <Link2 className="size-3.5" aria-hidden />
                        {t.addLink}
                      </Button>
                    )}
                  </span>
                </Field>
                {!inClass && (
                  <>
                    <div className="grid grid-cols-2 gap-2">
                      <Field label={t.maxAttempts} error={errors.maxAttempts}>
                        <Input type="number" min={1} max={10} value={d.maxAttempts} onChange={(e) => setD({ ...d, maxAttempts: e.target.value })} />
                      </Field>
                      {(d.formats.includes('ZIP') || d.formats.includes('GITHUB')) && (
                        <Field label={l.maxSizeMb} error={errors.maxSizeMb}>
                          <Input type="number" min={1} max={100} value={d.maxSizeMb} onChange={(e) => setD({ ...d, maxSizeMb: e.target.value })} />
                        </Field>
                      )}
                    </div>
                    {(d.formats.includes('ZIP') || d.formats.includes('GITHUB')) && (
                      <Field label={t.requiredFiles} hint={t.requiredFilesHint} error={errors.requiredFiles}>
                        <Input placeholder="index.html, style.css" value={d.requiredFiles} onChange={(e) => setD({ ...d, requiredFiles: e.target.value })} />
                      </Field>
                    )}
                  </>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
      <ErrorText>{error}</ErrorText>
      <div className="mt-4 flex justify-end gap-2">
        <Button variant="secondary" onClick={onClose}>
          {uz.common.cancel}
        </Button>
        <Button onClick={save} disabled={busy}>
          {busy ? uz.common.loading : uz.common.save}
        </Button>
      </div>
    </Modal>
  );
}

/** Ustoz materiallari (Figma maket, namuna, skrinshot) — hammaga ko'rinadi; ustoz rasm qo'shadi/o'chiradi. */
export function Materials({ a, base, staff, onChange }: { a: Assignment; base: string; staff: boolean; onChange: () => void }) {
  const links = a.attachments.filter((x) => x.url);
  const images = a.attachments.filter((x) => x.imagePath);
  if (!links.length && !images.length && !staff) return null;
  const remove = (id: string) => api.delete(`${base}/${a.id}/attachments/${id}`).then(onChange).catch(toast.error);
  return (
    <div className="mt-3 space-y-2">
      {links.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {links.map((x) => (
            <a
              key={x.id}
              href={x.url!}
              target="_blank"
              rel="noreferrer noopener"
              className="inline-flex max-w-full items-center gap-1.5 rounded-lg bg-white px-3 py-1.5 text-sm text-brand-700 ring-1 ring-sand-200 hover:ring-brand-500"
            >
              {/figma\.com/i.test(x.url!) ? <PenTool className="size-4 shrink-0" aria-hidden /> : <ExternalLink className="size-4 shrink-0" aria-hidden />}
              <span className="truncate">{x.title || new URL(x.url!).hostname}</span>
            </a>
          ))}
        </div>
      )}
      {(images.length > 0 || staff) && (
        <div className="flex flex-wrap items-center gap-2">
          {images.map((x) => (
            <span key={x.id} className="relative">
              <a href={`/api${x.imagePath}`} target="_blank" rel="noreferrer noopener" title={x.title ?? undefined}>
                <img src={`/api${x.imagePath}`} alt={x.title ?? ''} className="h-24 w-36 rounded-xl object-cover ring-1 ring-sand-200" />
              </a>
              {staff && (
                <button
                  type="button"
                  aria-label={uz.common.delete}
                  onClick={() => ask(uz.common.confirmDelete, () => remove(x.id))}
                  className="absolute -top-1.5 -right-1.5 grid size-6 place-items-center rounded-full bg-white text-alert-600 shadow ring-1 ring-sand-200"
                >
                  <Trash2 className="size-3.5" aria-hidden />
                </button>
              )}
            </span>
          ))}
          {staff && images.length < MAX_SUBMISSION_IMAGES && (
            <FileButton label={t.addMaterialImage} variant="secondary" accept="image/jpeg,image/png" endpoint={`${base}/${a.id}/attachments/images`} maxBytes={10 * MB} onDone={onChange} />
          )}
        </div>
      )}
    </div>
  );
}

/** Vazifa belgilari: usul, formatlar, muddat */
export function AssignmentMeta({ a }: { a: Assignment }) {
  const Icon = CHECK_ICON[a.checkMode];
  return (
    <span className="flex flex-wrap items-center gap-1.5 text-xs text-ink-muted">
      <Badge tone={a.checkMode === 'AI' ? 'brand' : a.checkMode === 'IN_CLASS' ? 'amber' : 'slate'}>
        <Icon className="mr-1 size-3" aria-hidden />
        {t.check[a.checkMode]}
      </Badge>
      {a.checkMode === 'IN_CLASS' && a.checkDate && <span>{t.inClassNote(formatDateOnly(a.checkDate))}</span>}
      {a.formats.map((f) => {
        const F = FORMAT_ICON[f];
        return (
          <span key={f} className="inline-flex items-center gap-1 rounded-full bg-sand-100 px-2 py-0.5">
            <F className="size-3" aria-hidden />
            {t.format[f]}
          </span>
        );
      })}
      {a.dueAt && <span>{`${l.dueAt}: ${formatDateTimeTashkent(a.dueAt)}`}</span>}
      {a.checkMode !== 'IN_CLASS' && submissionsClosed(a) && <Badge tone="red">{t.closed}</Badge>}
    </span>
  );
}

// ---------- Topshiriq ko'rinishi (ustoz va o'quvchi) ----------
export function SubmissionView({ s, downloadUrl, onRemoveImage, criteria }: { s: MySubmission; downloadUrl: string; onRemoveImage?: (id: string) => void; criteria?: Assignment['criteria'] }) {
  return (
    <div className="space-y-2 text-sm">
      <div className="flex flex-wrap items-center gap-1.5 text-xs text-ink-muted">
        <Badge tone="brand">{t.submitted}</Badge>
        {s.late && <Badge tone="amber">{t.late}</Badge>}
        {s.flagOk !== null && <Badge tone={s.flagOk ? 'green' : 'red'}>{s.flagOk ? t.flagOk : t.flagWrong}</Badge>}
        {s.grade !== null && <Badge tone="green">{`${l.graded}: ${s.grade}`}</Badge>}
        <span>{formatDateTimeTashkent(s.submittedAt)}</span>
        <span>· {t.attemptN(s.attempts)}</span>
      </div>
      {s.githubUrl && (
        <a href={s.githubUrl} target="_blank" rel="noreferrer noopener" className="flex items-center gap-1.5 text-brand-700 hover:underline">
          <GitBranch className="size-4" aria-hidden />
          <span className="truncate">{s.githubUrl}</span>
          {s.githubSha && <span className="font-mono text-xs text-ink-muted">{`${t.commit} ${s.githubSha.slice(0, 7)}`}</span>}
        </a>
      )}
      {s.file && (
        <Button size="sm" variant="secondary" onClick={() => openDownload(downloadUrl).catch(toast.error)}>
          <Code2 className="size-3.5" aria-hidden />
          {`${l.download}: ${s.file.originalName} · ${formatBytes(s.file.size)}`}
        </Button>
      )}
      {s.url && (
        <a href={s.url} target="_blank" rel="noreferrer noopener" className="flex items-center gap-1.5 break-all text-brand-700 hover:underline">
          <ExternalLink className="size-4 shrink-0" aria-hidden />
          {s.url}
        </a>
      )}
      {s.text && <p className="rounded-xl bg-white p-3 whitespace-pre-wrap ring-1 ring-sand-200">{s.text}</p>}
      {s.images.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {s.images.map((img) => (
            <span key={img.id} className="relative">
              <a href={`/api${img.path}`} target="_blank" rel="noreferrer noopener">
                <img src={`/api${img.path}`} alt="" className="size-24 rounded-xl object-cover ring-1 ring-sand-200" />
              </a>
              {onRemoveImage && (
                <button
                  type="button"
                  aria-label={uz.common.delete}
                  onClick={() => onRemoveImage(img.id)}
                  className="absolute -top-1.5 -right-1.5 grid size-6 place-items-center rounded-full bg-white text-alert-600 shadow ring-1 ring-sand-200"
                >
                  <Trash2 className="size-3.5" aria-hidden />
                </button>
              )}
            </span>
          ))}
        </div>
      )}
      {s.validation && <ValidationPanel r={s.validation} />}
      <AiFeedback s={s} criteria={criteria} />
    </div>
  );
}

/** Kod validatori natijasi: fayl bo'yicha, qator bilan (kod ishga tushirilmaydi). */
export function ValidationPanel({ r }: { r: ValidationReport }) {
  const [open, setOpen] = useState(r.errors > 0);
  const byFile = new Map<string, ValidationReport['issues']>();
  for (const i of r.issues) byFile.set(i.file, [...(byFile.get(i.file) ?? []), i]);
  const ok = !r.issues.length;
  return (
    <div className={cx('rounded-xl p-3 text-xs ring-1', ok ? 'bg-brand-50/60 ring-brand-100' : r.errors ? 'bg-alert-50 ring-alert-500/20' : 'bg-amber-50 ring-amber-200')}>
      <button type="button" onClick={() => setOpen(!open)} aria-expanded={open} className="flex w-full items-center gap-1.5 text-left font-semibold text-ink" disabled={ok}>
        {ok ? <ShieldCheck className="size-4 text-brand-600" aria-hidden /> : <ShieldAlert className={cx('size-4', r.errors ? 'text-alert-600' : 'text-amber-600')} aria-hidden />}
        {t.validation}:
        <span className="font-normal text-ink-soft">{ok ? t.valOk(r.checked) : t.valCounts(r.errors, r.warnings, r.checked)}</span>
        {!ok && <ChevronDown className={cx('ml-auto size-4 text-ink-muted transition-transform', open && 'rotate-180')} aria-hidden />}
      </button>
      {open && !ok && (
        <div className="mt-2 space-y-2">
          {[...byFile].map(([file, list]) => (
            <div key={file}>
              <div className="font-mono font-semibold text-ink">{file}</div>
              <ul className="mt-0.5 space-y-0.5">
                {list.map((i, k) => (
                  <li key={k} className="flex gap-2">
                    <span className={cx('w-10 shrink-0 font-mono', i.severity === 'error' ? 'text-alert-600' : 'text-amber-700')}>{i.line ? `:${i.line}` : '—'}</span>
                    <span className="text-ink-soft">
                      {i.message}
                      {i.detail && <span className="ml-1.5 font-mono text-[11px] text-ink-muted">({i.detail})</span>}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          ))}
          <p className="text-ink-muted">{t.valHint}</p>
        </div>
      )}
    </div>
  );
}

/** AI izohi (ball yo'q): o'quvchi ham darhol ko'radi — muddatgacha tuzatib qayta yuborishi mumkin. */
export function AiFeedback({ s, criteria }: { s: MySubmission; criteria?: Assignment['criteria'] }) {
  const [open, setOpen] = useState(true);
  const names = new Map(criteria?.map((c) => [c.id, c]));
  const found = s.aiResult?.issues?.length;
  if (!s.aiStatus || s.aiStatus === 'NONE') return null;
  return (
    <div className="rounded-xl bg-brand-50/60 p-3 text-xs ring-1 ring-brand-100">
      <button type="button" onClick={() => setOpen(!open)} aria-expanded={open} className="flex w-full items-center gap-1.5 text-left font-semibold text-ink" disabled={!s.aiResult}>
        <Sparkles className="size-4 text-brand-600" aria-hidden />
        {t.aiFeedback}
        {!open && !!found && <span className="font-normal text-ink-soft">{`${t.issues}: ${found}`}</span>}
        {s.aiResult && <ChevronDown className={cx('ml-auto size-4 text-ink-muted transition-transform', open && 'rotate-180')} aria-hidden />}
      </button>
      {(s.aiStatus === 'PENDING' || s.aiStatus === 'RUNNING') && <AiLoader label={t.aiPending} className="mt-1 text-xs" />}
      {s.aiStatus === 'FAILED' && <p className="mt-1 text-ink-muted">{t.aiFailed}</p>}
      {open && s.aiResult && <AiResultBody s={s} result={s.aiResult} names={names} />}
    </div>
  );
}

/** AI natijasi: xulosa chapdan o'ngga yoziladi, keyin qolgan bloklar ketma-ket chiqadi */
function AiResultBody({ s, result, names }: { s: MySubmission; result: NonNullable<MySubmission['aiResult']>; names: Map<string, Assignment['criteria'][number]> }) {
  const { shown, done } = useTyped(`task:${s.id}:${s.submittedAt}`, result.summary);
  let step = 0;
  return (
    <div className="mt-2 space-y-1.5 text-ink-soft">
      <p className="whitespace-pre-wrap">
        {shown}
        {!done && <span className="ai-caret" aria-hidden />}
      </p>
      {done && (
      <>
      {result.percent !== undefined && (
        <Rise step={step++} as="p" className="flex items-center gap-2">
          <span className="shrink-0"><Badge tone="brand">{t.aiSuggestion(result.percent)}</Badge></span>
          <span className="text-ink-muted">{t.aiSuggestionHint}</span>
        </Rise>
      )}
      {!!result.criteria?.length && (
        <Rise step={step++}><ul className="space-y-1 rounded-lg bg-white p-2 ring-1 ring-sand-200">
          {result.criteria.map((c) => {
            const k = names.get(c.criterionId);
            return (
              <li key={c.criterionId} className="flex gap-2">
                <span className="min-w-0 flex-1">
                  <b className="text-ink">{c.name ?? k?.name ?? t.criterionName}</b>
                  {c.comment && <span className="text-ink-muted"> — {c.comment}</span>}
                </span>
                {c.score !== undefined && <span className="shrink-0 font-mono text-ink">{`${c.score}/${c.maxPoints ?? k?.maxPoints ?? '?'}`}</span>}
              </li>
  );
              })}
            </ul></Rise>
          )}
          {!!result.issues?.length && (
            <Rise step={step++} className="space-y-1">
              <div className="font-semibold text-ink">{t.issues}</div>
              {result.issues.map((i, k) => (
                <div key={k} className="rounded-lg bg-white p-2 ring-1 ring-sand-200">
                  <div className={i.severity === 'error' ? 'text-alert-600' : 'text-amber-700'}>
                    <span className="font-mono">{`${i.file}${i.line ? `:${i.line}` : ''}`}</span> — {i.message}
                  </div>
                  {i.fix && <div className="mt-0.5 whitespace-pre-wrap text-ink-soft"><b>{t.fix}:</b> {i.fix}</div>}
                </div>
              ))}
            </Rise>
          )}
          {!result.issues && result.weaknesses.length > 0 && (
            <ul className="list-disc space-y-0.5 pl-4 text-alert-600">
              {result.weaknesses.map((w) => (
                <li key={w}>{w}</li>
              ))}
            </ul>
          )}
          {result.suggestions.length > 0 && (
            <Rise step={step++}><ul className="list-disc space-y-0.5 pl-4">
              {result.suggestions.map((w) => (
                <li key={w}>{w}</li>
              ))}
            </ul></Rise>
          )}
          </>
          )}
        </div>
  );
}

// ---------- O'quvchi: topshirish paneli ----------
function SendField({ label, placeholder, initial, multiline, hint, disabled, onSend }: { label: string; placeholder: string; initial: string; multiline?: boolean; hint?: string; disabled: boolean; onSend: (v: string) => Promise<unknown> }) {
  const [v, setV] = useState(initial);
  const [busy, setBusy] = useState(false);
  const send = async () => {
    setBusy(true);
    try {
      await onSend(v.trim());
      toast.success(t.submitted);
    } catch (e) {
      toast.error(e);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Field label={label} hint={hint}>
      <span className="flex flex-col gap-2 sm:flex-row sm:items-start">
        {multiline ? (
          <Textarea rows={4} value={v} placeholder={placeholder} onChange={(e) => setV(e.target.value)} disabled={disabled} />
        ) : (
          <Input value={v} placeholder={placeholder} onChange={(e) => setV(e.target.value)} disabled={disabled} />
        )}
        <Button variant="secondary" className="shrink-0" disabled={disabled || busy || !v.trim() || v.trim() === initial} onClick={send}>
          {busy ? uz.common.loading : t.send}
        </Button>
      </span>
    </Field>
  );
}

export function StudentSubmit({ a, mine, base, onChange }: { a: Assignment; mine: MySubmission | undefined; base: string; onChange: () => void }) {
  if (a.checkMode === 'IN_CLASS')
    return null; // tekshirish kuni vazifa belgilarida yozilgan
  const url = `${base}/${a.id}/submission`;
  const graded = mine?.grade != null;
  const closed = submissionsClosed(a);
  const left = a.maxAttempts - (mine?.attempts ?? 0);
  const noMore = !!mine && left <= 0;
  const put = (body: object) => api.put(url, body).then(onChange);
  return (
    <div className="mt-3 space-y-3 rounded-xl bg-sand-50 p-3 ring-1 ring-sand-200">
      {mine && (
        <SubmissionView
          s={mine}
          criteria={a.criteria}
          downloadUrl={`${base}/${a.id}/submissions/${mine.id}/file-url`}
          onRemoveImage={graded || closed ? undefined : (id) => api.delete(`${url}/images/${id}`).then(onChange).catch(toast.error)}
        />
      )}
      {mine?.grade != null && (
        <p className="text-sm">
          {l.yourGrade}: <b>{mine.grade}</b>
          {mine.feedback && <span className="block text-ink-muted">{mine.feedback}</span>}
        </p>
      )}
      {graded || closed ? (
        <p className="text-xs text-ink-muted">{graded ? t.graded : t.closedStudent}</p>
      ) : (
        <>
          <p className="text-xs font-medium text-ink-muted">{noMore ? t.noAttempts : t.attemptsLeft(mine ? left : a.maxAttempts)}</p>
          {a.checkMode === 'AI' && !noMore && <AiQuotaNote watch={mine?.submittedAt} note={uz.aiLimit.teacherChecks} />}
          <div className="flex flex-wrap items-start gap-2 empty:hidden">
            {a.checkMode === 'AI' && mine && !noMore && mine.aiStatus !== 'PENDING' && mine.aiStatus !== 'RUNNING' && (
              <Button size="sm" variant="secondary" onClick={() => api.post(`${url}/check`, {}).then(onChange).catch(toast.error)}>
                <Sparkles className="size-3.5" aria-hidden />
                {mine.aiResult ? t.aiRecheck : t.aiCheck}
              </Button>
            )}
            {a.formats.includes('ZIP') && !noMore && (
              <FileButton
                label={mine?.file && !mine.githubUrl ? l.resubmitZip : l.submitZip}
                variant="secondary"
                accept=".zip,application/zip"
                endpoint={url}
                maxBytes={a.maxSizeMb * MB}
                onDone={onChange}
              />
            )}
          </div>
          {a.formats.includes('GITHUB') && (
            <SendField label={t.format.GITHUB} placeholder={t.githubPlaceholder} hint={t.githubHint} initial={mine?.githubUrl ?? ''} disabled={noMore} onSend={(v) => put({ githubUrl: v })} />
          )}
          {a.formats.includes('LINK') && <SendField label={t.format.LINK} placeholder={t.linkPlaceholder} initial={mine?.url ?? ''} disabled={noMore} onSend={(v) => put({ url: v })} />}
          {a.formats.includes('FLAG') && <SendField label={t.format.FLAG} placeholder={t.flagPlaceholder} initial="" disabled={noMore} onSend={(v) => put({ flag: v })} />}
          {a.formats.includes('TEXT') && <SendField label={t.format.TEXT} placeholder={t.textPlaceholder} initial={mine?.text ?? ''} multiline disabled={noMore} onSend={(v) => put({ text: v })} />}
          {a.formats.includes('IMAGE') && (mine?.images.length ?? 0) < MAX_SUBMISSION_IMAGES && (
            <div className="flex flex-wrap items-center gap-2">
              <FileButton label={t.addImage} variant="secondary" accept="image/jpeg,image/png" endpoint={`${url}/images`} maxBytes={10 * MB} onDone={onChange} />
              <span className="text-xs text-ink-muted">{t.imagesHint(MAX_SUBMISSION_IMAGES)}</span>
            </div>
          )}
        </>
      )}
    </div>
  );
}
