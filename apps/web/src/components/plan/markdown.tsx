'use client';

import { isValidElement, type ReactNode } from 'react';
import ReactMarkdown, { type Components } from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { textAttrs } from '@/lib/bidi';
import { cx } from '../ui';

const plain = (n: ReactNode): string =>
  Array.isArray(n) ? n.map(plain).join('') : isValidElement<{ children?: ReactNode }>(n) ? plain(n.props.children) : typeof n === 'string' ? n : '';
const dirOf = (n: ReactNode) => textAttrs(plain(n));

// Notion uslubi: toza tipografiya, kod bloklari, jadval, iqtibos. HTML o'chiq (xavfsiz).
const components: Components = {
  h1: ({ children }) => <h2 className="mt-6 mb-2 text-2xl" {...dirOf(children)}>{children}</h2>,
  h2: ({ children }) => <h3 className="mt-5 mb-2 text-xl" {...dirOf(children)}>{children}</h3>,
  h3: ({ children }) => <h4 className="mt-4 mb-1.5 text-base font-semibold" {...dirOf(children)}>{children}</h4>,
  p: ({ children }) => <p className="my-2 leading-relaxed" {...dirOf(children)}>{children}</p>,
  ul: ({ children }) => <ul className="my-2 list-disc space-y-1 ps-6 marker:text-brand-600" {...dirOf(children)}>{children}</ul>,
  ol: ({ children }) => <ol className="my-2 list-decimal space-y-1 ps-6 marker:text-ink-muted" {...dirOf(children)}>{children}</ol>,
  blockquote: ({ children }) => <blockquote className="my-3 border-s-4 border-brand-300 bg-brand-50/50 py-1 ps-4 text-ink-soft" {...dirOf(children)}>{children}</blockquote>,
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
      <table className="w-full text-start text-sm ring-1 ring-sand-200">{children}</table>
    </div>
  ),
  th: ({ children }) => <th className="border-b border-sand-200 bg-sand-50 px-3 py-2 text-left font-semibold" {...dirOf(children)}>{children}</th>,
  td: ({ children }) => <td className="border-b border-sand-100 px-3 py-2 text-left" {...dirOf(children)}>{children}</td>,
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
