'use client';

import { ChevronLeft, Copy, Layers, ListPlus, Pencil, Plus, Sparkles, Trash2 } from 'lucide-react';
import { useState } from 'react';
import {
  questionFormSchema,
  topicCreateSchema,
  topicUpdateSchema,
  unitCreateSchema,
  unitUpdateSchema,
  uz,
  VOCAB_LEARNED_BOX,
  vocabCreateSchema,
  vocabTestSchema,
  vocabUpdateSchema,
  type AttemptResult,
  type TopicDetail,
  type TopicSummary,
  type Unit,
} from '@edex/shared';
import { formatDateTimeTashkent } from '@edex/shared';
import { api } from '@/lib/api';
import { textAttrs } from '@/lib/bidi';
import { fullName } from '@/lib/options';
import { EntityForm, type FieldDef, type FormValues } from '../entity-form';
import { Badge, Button, Card, cx, ErrorText, Skeleton } from '../ui';
import { toast } from '../feedback';
import { confirmDelete, useLms } from './use-lms';
import { SpeakButton, VocabPractice } from './vocab-cards';
import { CopyUnits, ImportWords } from './vocab-tools';

const t = uz.lms;

type FormState = {
  title: string;
  fields: FieldDef[];
  initial: FormValues;
  schema: Parameters<typeof EntityForm>[0]['schema'];
  isEdit?: boolean;
  submit: (data: unknown) => Promise<unknown>;
};

const unitFields: FieldDef[] = [
  { name: 'title', label: t.unitTitle },
  { name: 'position', label: t.position, type: 'number' },
];
const topicFields: FieldDef[] = [
  { name: 'title', label: t.topicTitle },
  { name: 'body', label: t.topicBody, type: 'textarea' },
  { name: 'position', label: t.position, type: 'number' },
];

const wordFields: FieldDef[] = [
  { name: 'word', label: t.word },
  { name: 'translation', label: t.translation },
  { name: 'example', label: t.example },
];

/** Til kursi rejasi: ustoz tuzadi, o'quvchi o'qiydi va test topshiradi. */
export function Units({ groupId, staff }: { groupId: string; staff: boolean }) {
  const units = useLms<Unit[]>(groupId, '/units');
  const [topicId, setTopicId] = useState<string | null>(null);
  const [form, setForm] = useState<FormState | null>(null);
  const [copying, setCopying] = useState(false);
  const base = `/groups/${groupId}`;

  const save = (fn: (data: unknown) => Promise<unknown>) => async (data: unknown) => {
    await fn(data);
    setForm(null);
    units.refresh();
  };

  if (topicId)
    return (
      <>
        <TopicView groupId={groupId} topicId={topicId} staff={staff} onBack={() => setTopicId(null)} setForm={setForm} />
        {form && <EntityForm {...form} onSubmit={form.submit} onClose={() => setForm(null)} />}
      </>
    );

  const editTopic = (tp: TopicSummary) =>
    setForm({
      title: uz.common.edit,
      fields: topicFields,
      isEdit: true,
      initial: { title: tp.title, body: tp.body ?? '', position: String(tp.position) },
      schema: topicUpdateSchema,
      submit: save((d) => api.patch(`${base}/topics/${tp.id}`, d)),
    });

  return (
    <div className="space-y-3">
      {staff && (
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={() => setCopying(true)}>
            <Copy className="size-4" aria-hidden />
            {t.copyUnits}
          </Button>
          <Button
            onClick={() =>
              setForm({
                title: t.newUnit,
                fields: unitFields,
                initial: {},
                schema: unitCreateSchema,
                submit: save((d) => api.post(`${base}/units`, d)),
              })
            }
          >
            {t.newUnit}
          </Button>
        </div>
      )}
      <ErrorText>{units.error?.message}</ErrorText>
      {units.isLoading && <Skeleton />}
      {units.data?.length === 0 && <p className="text-sm text-sand-500">{t.noUnits}</p>}

      {units.data?.map((u, i) => (
        <Card key={u.id}>
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-semibold">
              <span className="mr-2 text-brand-600">Unit {i + 1}</span>
              {u.title}
            </h3>
            {staff && (
              <div className="flex gap-1">
                <Button
                  size="sm"
                  onClick={() =>
                    setForm({
                      title: t.newTopic,
                      fields: topicFields,
                      initial: {},
                      schema: topicCreateSchema,
                      submit: save((d) => api.post(`${base}/units/${u.id}/topics`, d)),
                    })
                  }
                >
                  {t.newTopic}
                </Button>
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() =>
                    setForm({
                      title: uz.common.edit,
                      fields: unitFields,
                      isEdit: true,
                      initial: { title: u.title, position: String(u.position) },
                      schema: unitUpdateSchema,
                      submit: save((d) => api.patch(`${base}/units/${u.id}`, d)),
                    })
                  }
                >
                  <Pencil className="size-3.5" aria-hidden />
                  {uz.common.edit}
                </Button>
                <Button size="sm" variant="danger" onClick={() => confirmDelete(`${base}/units/${u.id}`, units.refresh)}>
                  <Trash2 className="size-3.5" aria-hidden />
                  {uz.common.delete}
                </Button>
              </div>
            )}
          </div>
          {u.topics.length === 0 && <p className="text-sm text-sand-500">{t.noTopics}</p>}
          <ul className="divide-y divide-sand-100">
            {u.topics.map((tp) => (
              <li key={tp.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                <button type="button" className="text-left" onClick={() => setTopicId(tp.id)}>
                  <span className="font-medium text-brand-700 hover:underline">{tp.title}</span>
                  <span className="block text-xs text-sand-500">{t.counts(tp._count.vocab, tp._count.questions)}</span>
                </button>
                {!!tp.due && <Badge tone="amber">{t.dueCount(tp.due)}</Badge>}
                {staff && (
                  <div className="flex gap-1">
                    <Button size="sm" variant="ghost" onClick={() => editTopic(tp)}>
                      <Pencil className="size-3.5" aria-hidden />
                      {uz.common.edit}
                    </Button>
                    <Button size="sm" variant="danger" onClick={() => confirmDelete(`${base}/topics/${tp.id}`, units.refresh)}>
                      <Trash2 className="size-3.5" aria-hidden />
                      {uz.common.delete}
                    </Button>
                  </div>
                )}
              </li>
            ))}
          </ul>
        </Card>
      ))}

      {form && <EntityForm {...form} onSubmit={form.submit} onClose={() => setForm(null)} />}
      {copying && <CopyUnits groupId={groupId} onDone={units.refresh} onClose={() => setCopying(false)} />}
    </div>
  );
}

function TopicView({
  groupId,
  topicId,
  staff,
  onBack,
  setForm,
}: {
  groupId: string;
  topicId: string;
  staff: boolean;
  onBack: () => void;
  setForm: (f: FormState | null) => void;
}) {
  const topic = useLms<TopicDetail>(groupId, `/topics/${topicId}`);
  const [importing, setImporting] = useState(false);
  const [practicing, setPracticing] = useState(false);
  const base = `/groups/${groupId}`;
  const save = (fn: (data: unknown) => Promise<unknown>) => async (data: unknown) => {
    await fn(data);
    setForm(null);
    topic.refresh();
  };

  if (topic.isLoading) return <Skeleton kind="detail" />;
  if (!topic.data) return <ErrorText>{topic.error?.message ?? uz.errors.notFound}</ErrorText>;
  const tp = topic.data;

  return (
    <div className="space-y-4">
      <button type="button" onClick={onBack} className="text-sm text-sand-500 hover:underline">
        <ChevronLeft className="inline size-4" aria-hidden /> {uz.common.back}
      </button>
      <h2 className="text-xl font-semibold tracking-tight">{tp.title}</h2>
      {tp.body && (
        <div className="text-sm text-ink-soft">
          {tp.body.split('\n').map((line, i) => (
            <p key={i} className="min-h-5" {...textAttrs(line)}>
              {line}
            </p>
          ))}
        </div>
      )}

      <Card>
        <div className="mb-2 flex items-center justify-between">
          <h3 className="font-semibold">
            {t.vocab} ({tp.vocab.length})
            {!staff && tp.vocab.length > 0 && (
              <span className="block text-xs font-normal text-ink-muted">
                {t.learnedCount(tp.vocab.filter((v) => (v.box ?? 0) >= VOCAB_LEARNED_BOX).length, tp.vocab.length)}
              </span>
            )}
          </h3>
          {!staff && tp.vocab.length > 0 && (
            <Button size="sm" keepLabel onClick={() => setPracticing(true)}>
              <Layers className="size-3.5" aria-hidden />
              {t.practice(tp.vocab.filter((v) => v.due).length)}
            </Button>
          )}
          {staff && (
            <div className="flex gap-1">
              <Button size="sm" variant="secondary" onClick={() => setImporting(true)}>
                <ListPlus className="size-3.5" aria-hidden />
                {t.importWords}
              </Button>
              <Button
                size="sm"
                onClick={() =>
                  setForm({
                    title: t.addWord,
                    fields: wordFields,
                    initial: {},
                    schema: vocabCreateSchema,
                    submit: save((d) => api.post(`${base}/topics/${topicId}/vocab`, d)),
                  })
                }
              >
                <Plus className="size-3.5" aria-hidden />
                {t.addWord}
              </Button>
            </div>
          )}
        </div>
        {tp.vocab.length === 0 ? (
          <p className="text-sm text-sand-500">{t.noVocab}</p>
        ) : (
          <ul className="divide-y divide-sand-100 text-sm">
            {tp.vocab.map((v) => (
              <li key={v.id} className="flex items-start justify-between gap-3 py-2">
                <div className="flex min-w-0 items-start gap-1.5">
                  <SpeakButton text={v.word} language={tp.language} />
                  <div className="min-w-0 self-center">
                    <bdi className="font-semibold" {...textAttrs(v.word)}>
                      {v.word}
                    </bdi>{' '}
                    — {v.translation}
                    {v.example && (
                      <span className="block w-fit text-sm text-ink-muted italic" {...textAttrs(v.example)}>
                        {v.example}
                      </span>
                    )}
                  </div>
                </div>
                {(v.box ?? 0) >= VOCAB_LEARNED_BOX && <Badge tone="green">{t.learned}</Badge>}
                {staff && (
                  <div className="flex shrink-0 gap-1">
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() =>
                        setForm({
                          title: t.editWord,
                          fields: wordFields,
                          isEdit: true,
                          initial: { word: v.word, translation: v.translation, example: v.example ?? '' },
                          schema: vocabUpdateSchema,
                          submit: save((d) => api.patch(`${base}/vocab/${v.id}`, d)),
                        })
                      }
                    >
                      <Pencil className="size-3.5" aria-hidden />
                      {uz.common.edit}
                    </Button>
                    <Button size="sm" variant="ghost" onClick={() => confirmDelete(`${base}/vocab/${v.id}`, topic.refresh)}>
                      <Trash2 className="size-3.5" aria-hidden />
                      {uz.common.delete}
                    </Button>
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}
      </Card>

      {!!tp.learners?.length && tp.vocab.length > 0 && (
        <Card>
          <h3 className="font-semibold">{t.learners}</h3>
          <p className="mb-2 text-xs text-ink-muted">{t.learnersHint}</p>
          <ul className="divide-y divide-sand-100 text-sm">
            {tp.learners.map((l) => (
              <li key={l.student.id} className="flex justify-between gap-3 py-2">
                <span>{fullName(l.student)}</span>
                <span className="text-ink-muted">
                  {t.learnersStarted(l.started)} ·{' '}
                  <b className="text-ink">
                    {l.learned} / {tp.vocab.length}
                  </b>
                </span>
              </li>
            ))}
          </ul>
        </Card>
      )}

      <Card>
        <div className="mb-2 flex items-center justify-between">
          <h3 className="font-semibold">
            {t.test} ({tp.questions.length})
          </h3>
          {staff && (
            <div className="flex gap-1">
              {tp.vocab.length > 0 && (
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() =>
                    setForm({
                      title: t.makeTest,
                      fields: [
                        { name: 'max', label: t.makeTestCount, type: 'number', hint: t.makeTestHint },
                        ...(tp.questions.length ? [{ name: 'replace', label: t.makeTestReplace, type: 'checkbox' as const, hint: t.makeTestReplaceHint }] : []),
                      ],
                      initial: { max: String(Math.min(20, tp.vocab.length * 2)) },
                      schema: vocabTestSchema,
                      submit: save(async (d) => {
                        const r = await api.post<{ created: number }>(`${base}/topics/${topicId}/questions/generate`, d);
                        toast.success(t.testMade(r.created));
                      }),
                    })
                  }
                >
                  <Sparkles className="size-3.5" aria-hidden />
                  {t.makeTest}
                </Button>
              )}
              <Button
                size="sm"
                onClick={() =>
                  setForm({
                    title: t.addQuestion,
                    fields: [
                      { name: 'text', label: t.question, type: 'textarea' },
                      { name: 'optionsText', label: t.optionsText, type: 'textarea' },
                      { name: 'correct', label: t.correctOption, type: 'number' },
                    ],
                    initial: { correct: '1' },
                    schema: questionFormSchema,
                    submit: save((d) => api.post(`${base}/topics/${topicId}/questions`, d)),
                  })
                }
              >
                <Plus className="size-3.5" aria-hidden />
                {t.addQuestion}
              </Button>
            </div>
          )}
        </div>
        {tp.questions.length === 0 ? (
          <p className="text-sm text-sand-500">{t.noQuestions}</p>
        ) : staff ? (
          <ol className="space-y-3 text-sm">
            {tp.questions.map((q, i) => (
              <li key={q.id} className="flex items-start justify-between gap-3">
                <div>
                  <p className="font-medium">
                    {i + 1}. <bdi {...textAttrs(q.text)}>{q.text}</bdi>
                  </p>
                  <ul className="mt-1 space-y-0.5">
                    {q.options.map((o, oi) => (
                      <li key={oi} className={cx(oi === q.correctIndex && 'font-semibold text-brand-700')}>
                        {String.fromCharCode(65 + oi)}) <bdi {...textAttrs(o)}>{o}</bdi>
                      </li>
                    ))}
                  </ul>
                </div>
                <Button size="sm" variant="ghost" onClick={() => confirmDelete(`${base}/questions/${q.id}`, topic.refresh)}>
                  <Trash2 className="size-3.5" aria-hidden />
                  {uz.common.delete}
                </Button>
              </li>
            ))}
          </ol>
        ) : (
          <TestRunner groupId={groupId} topic={tp} onDone={topic.refresh} />
        )}
      </Card>

      <Card>
        <h3 className="mb-2 font-semibold">{t.attempts}</h3>
        {tp.attempts.length === 0 ? (
          <p className="text-sm text-sand-500">{t.noAttempts}</p>
        ) : (
          <ul className="divide-y divide-sand-100 text-sm">
            {tp.attempts.map((a) => (
              <li key={a.id} className="flex justify-between gap-3 py-2">
                <span>{a.student ? fullName(a.student) : formatDateTimeTashkent(a.createdAt)}</span>
                <span className="text-ink-muted">
                  {a.student && `${formatDateTimeTashkent(a.createdAt)} · `}
                  <b className="text-ink">
                    {a.score} / {a.total}
                  </b>
                </span>
              </li>
            ))}
          </ul>
        )}
      </Card>
      {practicing && (
        <VocabPractice
          groupId={groupId}
          words={tp.vocab}
          language={tp.language}
          onClose={() => {
            setPracticing(false);
            topic.refresh();
          }}
        />
      )}
      {importing && <ImportWords groupId={groupId} topicId={topicId} arabic={tp.language === 'ar'} onDone={topic.refresh} onClose={() => setImporting(false)} />}
    </div>
  );
}

function TestRunner({ groupId, topic, onDone }: { groupId: string; topic: TopicDetail; onDone: () => void }) {
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [result, setResult] = useState<AttemptResult | null>(null);
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);
  const byQuestion = new Map(result?.results.map((r) => [r.questionId, r]));

  async function submit() {
    setError(undefined);
    if (topic.questions.some((q) => answers[q.id] === undefined)) return setError(uz.errors.answerAll);
    setBusy(true);
    try {
      setResult(await api.post<AttemptResult>(`/groups/${groupId}/topics/${topic.id}/attempts`, { answers }));
      onDone();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="font-test space-y-4">
      {topic.questions.map((q, i) => {
        const r = byQuestion.get(q.id);
        return (
          <fieldset key={q.id} className="space-y-1.5" disabled={!!result}>
            <legend className="mb-1 text-sm font-medium">
              {i + 1}. <bdi {...textAttrs(q.text)}>{q.text}</bdi>{' '}
              {r && <Badge tone={r.chosen === r.correctIndex ? 'green' : 'red'}>{r.chosen === r.correctIndex ? t.correct : t.wrong}</Badge>}
            </legend>
            {q.options.map((o, oi) => {
              const on = answers[q.id] === oi;
              return (
                <button
                  key={oi}
                  type="button"
                  role="radio"
                  aria-checked={on}
                  disabled={!!result}
                  onClick={() => setAnswers({ ...answers, [q.id]: oi })}
                  className={cx(
                    'flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-sm ring-1 ring-sand-200 transition-colors enabled:hover:bg-sand-50',
                    !r && on && 'bg-brand-50 ring-brand-500',
                    r && oi === r.correctIndex && 'bg-brand-100 font-semibold ring-brand-500',
                    r && oi === r.chosen && r.chosen !== r.correctIndex && 'bg-alert-50 ring-alert-500',
                  )}
                >
                  <span className={cx('grid size-5 shrink-0 place-items-center rounded-full ring-2', on ? 'ring-brand-600' : 'ring-sand-300')}>
                    {on && <span className="size-2.5 rounded-full bg-brand-600" />}
                  </span>
                  <span {...textAttrs(o)}>{o}</span>
                </button>
              );
            })}
          </fieldset>
        );
      })}
      <ErrorText>{error}</ErrorText>
      {result ? (
        <div className="flex items-center justify-between gap-3 rounded-xl bg-brand-50 p-3">
          <b>{t.result(result.score, result.total)}</b>
          <Button
            size="sm"
            variant="secondary"
            onClick={() => {
              setResult(null);
              setAnswers({});
            }}
          >
            {t.startTest}
          </Button>
        </div>
      ) : (
        <Button onClick={submit} disabled={busy}>
          {busy ? uz.common.loading : t.submitTest}
        </Button>
      )}
    </div>
  );
}
