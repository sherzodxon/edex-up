'use client';

import { BookOpenText } from 'lucide-react';
import { uz, type PlanLessonRow } from '@edex/shared';
import { textAttrs } from '@/lib/bidi';
import { LessonVideo } from '../lms/lesson-video';
import { Markdown } from './markdown';

const t = uz.plan;

/** Terminlar — darsda albatta aytiladigan atamalar. */
export function TermList({ terms }: { terms: PlanLessonRow['terms'] }) {
  if (!terms.length) return null;
  return (
    <section className="rounded-2xl bg-sand-50 p-4 ring-1 ring-sand-200">
      <h3 className="mb-3 flex items-center gap-2 text-sm font-semibold text-ink-soft">
        <BookOpenText className="size-4 text-brand-600" aria-hidden />
        {t.terms}
      </h3>
      <dl className="grid gap-x-6 gap-y-2.5 sm:grid-cols-2">
        {terms.map((x) => (
          <div key={x.term} className="min-w-0">
            <dt className="text-left font-mono text-sm font-semibold text-brand-800" {...textAttrs(x.term)}>{x.term}</dt>
            {x.definition && <dd className="text-left text-sm text-ink-muted" {...textAttrs(x.definition)}>{x.definition}</dd>}
          </div>
        ))}
      </dl>
    </section>
  );
}

/** Dars sahifasi (Notion ko'rinishi): mavzu, video, konspekt, terminlar. `videoUrl` — `.../video-url` endpoint. */
export function LessonView({ lesson, videoUrl, meta }: { lesson: Pick<PlanLessonRow, 'title' | 'content' | 'terms' | 'videoFile'>; videoUrl: string; meta?: React.ReactNode }) {
  return (
    <article className="space-y-4">
      <header>
        {meta && <div className="mb-1 flex flex-wrap items-center gap-2 text-xs text-ink-muted">{meta}</div>}
        <h2 className="text-3xl leading-tight" {...textAttrs(lesson.title)}>{lesson.title}</h2>
      </header>
      {lesson.videoFile && <LessonVideo key={lesson.videoFile.id} endpoint={videoUrl} />}
      {lesson.content ? <Markdown text={lesson.content} /> : null}
      <TermList terms={lesson.terms} />
    </article>
  );
}
