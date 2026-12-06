'use client';

import ReactMarkdown, { type Components } from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { cx } from '../ui';

// Notion uslubi: toza tipografiya, kod bloklari, jadval, iqtibos. HTML o'chiq (xavfsiz).
const components: Components = {
  h1: ({ children }) => <h2 className="mt-6 mb-2 text-2xl">{children}</h2>,
  h2: ({ children }) => <h3 className="mt-5 mb-2 text-xl">{children}</h3>,
  h3: ({ children }) => <h4 className="mt-4 mb-1.5 text-base font-semibold">{children}</h4>,
  p: ({ children }) => <p className="my-2 leading-relaxed">{children}</p>,
  ul: ({ children }) => <ul className="my-2 list-disc space-y-1 pl-6 marker:text-brand-600">{children}</ul>,
  ol: ({ children }) => <ol className="my-2 list-decimal space-y-1 pl-6 marker:text-ink-muted">{children}</ol>,
  blockquote: ({ children }) => <blockquote className="my-3 border-l-4 border-brand-300 bg-brand-50/50 py-1 pl-4 text-ink-soft">{children}</blockquote>,
  a: ({ children, href }) => (
    <a href={href} target="_blank" rel="noreferrer noopener" className="text-brand-700 underline underline-offset-2">
      {children}
    </a>
  ),
  code: ({ children, className }) =>
    className ? (
      <code className={cx('font-mono text-[13px]', className)}>{children}</code>
    ) : (
      <code className="rounded-md bg-sand-100 px-1.5 py-0.5 font-mono text-[0.85em] text-alert-600">{children}</code>
    ),
  pre: ({ children }) => <pre className="scrollbar-thin my-3 overflow-x-auto rounded-xl bg-ink p-4 text-sand-50">{children}</pre>,
  table: ({ children }) => (
    <div className="scrollbar-thin my-3 overflow-x-auto">
      <table className="w-full text-left text-sm ring-1 ring-sand-200">{children}</table>
    </div>
  ),
  th: ({ children }) => <th className="border-b border-sand-200 bg-sand-50 px-3 py-2 font-semibold">{children}</th>,
  td: ({ children }) => <td className="border-b border-sand-100 px-3 py-2">{children}</td>,
  hr: () => <hr className="my-5 border-sand-200" />,
};

export function Markdown({ text, className }: { text: string; className?: string }) {
  return (
    <div className={cx('min-w-0 text-[15px] text-ink', className)}>
      <ReactMarkdown remarkPlugins={[remarkGfm]} components={components}>
        {text}
      </ReactMarkdown>
    </div>
  );
}
