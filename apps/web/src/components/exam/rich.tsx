'use client';

import 'katex/dist/katex.min.css';
import { Node, mergeAttributes } from '@tiptap/core';
import { EditorContent, useEditor, useEditorState } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import { NodeSelection } from '@tiptap/pm/state';
import { Bold, Italic, Sigma, Underline } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { uz } from '@edex/shared';
import { contentToTiptap, emptyContent, parseContent, renderLatex, tiptapToContent, type RichContent } from '@edex/shared/exam';
import { textAttrs } from '@/lib/bidi';
import { Button, cx, Input, Modal } from '../ui';

const t = uz.exam;

/** KaTeX HTML (trust: false) — xavfsiz. */
function MathSpan({ latex }: { latex: string }) {
  const html = useMemo(() => renderLatex(latex, { big: true }), [latex]);
  return <span className="mx-0.5 inline-block max-w-full overflow-x-auto overflow-y-hidden py-0.5 pr-0.5 align-middle" dangerouslySetInnerHTML={{ __html: html }} />;
}

/** Savol/variant matnini ko'rsatish (o'quvchi va ustoz uchun bir xil). */
export function RichView({ content, className }: { content: unknown; className?: string }) {
  const c = parseContent(content) ?? emptyContent();
  return (
    <div className={cx('min-w-0 space-y-1 leading-relaxed [overflow-wrap:anywhere]', className)}>
      {c.blocks.map((b, i) => (
        <p key={i} className="whitespace-pre-wrap" {...textAttrs(b.map((s) => (s.type === 'math' ? '' : s.text)).join(''))}>
          {b.map((s, j) =>
            s.type === 'math' ? (
              <MathSpan key={j} latex={s.latex} />
            ) : (
              <span key={j} className={cx(s.bold && 'font-semibold', s.italic && 'italic', s.underline && 'underline')}>
                {s.text}
              </span>
            ),
          )}
        </p>
      ))}
    </div>
  );
}

const MathInline = Node.create({
  name: 'mathInline',
  group: 'inline',
  inline: true,
  atom: true,
  selectable: true,
  addAttributes: () => ({ latex: { default: '' } }),
  parseHTML: () => [{ tag: 'span[data-latex]', getAttrs: (el) => ({ latex: (el as HTMLElement).dataset.latex ?? '' }) }],
  renderHTML: ({ HTMLAttributes }) => ['span', mergeAttributes(HTMLAttributes, { 'data-latex': HTMLAttributes.latex })],
  addNodeView: () => ({ node }) => {
    const dom = document.createElement('span');
    dom.className = 'mx-0.5 inline-block cursor-pointer rounded px-0.5 align-middle hover:bg-brand-50';
    dom.innerHTML = renderLatex(String(node.attrs.latex), { big: true });
    return { dom };
  },
});

const PALETTE: [string, string][] = [
  ['\\frac{a}{b}', '\\frac{}{}'],
  ['x^{2}', '^{}'],
  ['x_{1}', '_{}'],
  ['\\sqrt{x}', '\\sqrt{}'],
  ['\\sqrt[n]{x}', '\\sqrt[]{}'],
  ['\\pi', '\\pi'],
  ['\\alpha', '\\alpha'],
  ['\\beta', '\\beta'],
  ['\\le', '\\le'],
  ['\\ge', '\\ge'],
  ['\\ne', '\\ne'],
  ['\\pm', '\\pm'],
  ['\\cdot', '\\cdot'],
  ['\\times', '\\times'],
  ['\\div', '\\div'],
  ['\\infty', '\\infty'],
  ['\\sum', '\\sum_{i=1}^{n}'],
  ['\\int', '\\int_{a}^{b}'],
  ['\\log', '\\log_{}'],
  ['\\sin', '\\sin'],
];

function FormulaDialog({ initial, onSave, onClose }: { initial: string; onSave: (latex: string) => void; onClose: () => void }) {
  const [latex, setLatex] = useState(initial);
  let html = '';
  let error = false;
  try {
    html = latex.trim() ? renderLatex(latex, { throwOnError: true, display: true }) : '';
  } catch {
    error = true;
  }
  return (
    <Modal title={t.formulaTitle} onClose={onClose}>
      <div className="space-y-3">
        <div className="flex flex-wrap gap-1">
          {PALETTE.map(([view, insert]) => (
            <button
              key={view}
              type="button"
              className="min-h-9 min-w-9 rounded-lg bg-sand-50 px-2 ring-1 ring-sand-200 hover:bg-brand-50"
              onClick={() => setLatex((v) => v + insert)}
              dangerouslySetInnerHTML={{ __html: renderLatex(view) }}
            />
          ))}
        </div>
        <Input autoFocus value={latex} onChange={(e) => setLatex(e.target.value)} placeholder="\\frac{1}{2} x^2" className="font-mono" />
        <div className="min-h-16 rounded-xl bg-sand-50 p-3 text-center">
          <div className="mb-1 text-left text-xs text-sand-500">{t.formulaPreview}</div>
          {error ? <span className="text-sm text-alert-600">{t.formulaInvalid}</span> : <span dangerouslySetInnerHTML={{ __html: html }} />}
        </div>
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose}>
            {uz.common.cancel}
          </Button>
          <Button disabled={error || !latex.trim()} onClick={() => onSave(latex.trim())}>
            {t.formulaInsert}
          </Button>
        </div>
      </div>
    </Modal>
  );
}

/** Matn muharriri: qalin/qiya/tagiga chizilgan + formula (LaTeX, jonli KaTeX). Formulani bosib tahrirlash mumkin. */
export function RichEditor({ value, onChange, placeholder, compact }: { value: unknown; onChange: (c: RichContent) => void; placeholder?: string; compact?: boolean }) {
  const [formula, setFormula] = useState<{ latex: string; pos: number | null } | null>(null);
  const editor = useEditor({
    immediatelyRender: false,
    extensions: [
      StarterKit.configure({
        heading: false,
        blockquote: false,
        bulletList: false,
        orderedList: false,
        listItem: false,
        listKeymap: false,
        code: false,
        codeBlock: false,
        horizontalRule: false,
        strike: false,
        link: false,
      }),
      MathInline,
    ],
    content: contentToTiptap(parseContent(value)),
    onUpdate: ({ editor }) => onChange(tiptapToContent(editor.getJSON())),
    editorProps: {
      attributes: {
        class: cx('px-4 py-2.5 text-sm outline-none whitespace-pre-wrap', compact ? 'min-h-11' : 'min-h-24'),
        ...(placeholder ? { 'aria-label': placeholder } : {}),
      },
      handleClickOn: (_view, _pos, node, nodePos) => {
        if (node.type.name !== 'mathInline') return false;
        setFormula({ latex: String(node.attrs.latex), pos: nodePos });
        return true;
      },
    },
  });
  const state = useEditorState({
    editor,
    selector: ({ editor: e }) => ({ bold: !!e?.isActive('bold'), italic: !!e?.isActive('italic'), underline: !!e?.isActive('underline') }),
  });

  // tashqaridan yangi qiymat (masalan boshqa savolni ochish) — faqat farq bo'lsa
  useEffect(() => {
    if (!editor) return;
    const next = JSON.stringify(parseContent(value));
    if (next !== JSON.stringify(tiptapToContent(editor.getJSON()))) editor.commands.setContent(contentToTiptap(parseContent(value)));
  }, [editor, value]);

  function saveFormula(latex: string) {
    if (!editor || !formula) return;
    if (formula.pos !== null) {
      editor.chain().focus().command(({ tr }) => {
        tr.setNodeMarkup(formula.pos!, undefined, { latex });
        return true;
      }).run();
    } else {
      editor.chain().focus().insertContent({ type: 'mathInline', attrs: { latex } }).insertContent(' ').run();
    }
    setFormula(null);
  }

  function openFormula() {
    const sel = editor?.state.selection;
    if (sel instanceof NodeSelection && sel.node.type.name === 'mathInline') setFormula({ latex: String(sel.node.attrs.latex), pos: sel.from });
    else setFormula({ latex: '', pos: null });
  }

  const tool = (on: boolean, label: string, Icon: typeof Bold, run: () => void) => (
    <button
      type="button"
      aria-label={label}
      title={label}
      aria-pressed={on}
      onMouseDown={(e) => e.preventDefault()}
      onClick={run}
      className={cx('grid size-8 place-items-center rounded-lg transition-colors', on ? 'bg-brand-50 text-brand-700' : 'text-ink-muted hover:bg-sand-100')}
    >
      <Icon className="size-4" aria-hidden />
    </button>
  );

  return (
    <div className="rounded-xl bg-white ring-1 ring-sand-200 focus-within:ring-2 focus-within:ring-brand-500">
      <div className="flex items-center gap-0.5 border-b border-sand-100 px-1.5 py-1">
        {tool(!!state?.bold, t.bold, Bold, () => editor?.chain().focus().toggleBold().run())}
        {tool(!!state?.italic, t.italic, Italic, () => editor?.chain().focus().toggleItalic().run())}
        {tool(!!state?.underline, t.underline, Underline, () => editor?.chain().focus().toggleUnderline().run())}
        <span className="mx-1 h-5 w-px bg-sand-200" />
        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={openFormula}
          className="inline-flex h-8 items-center gap-1 rounded-lg px-2 text-xs font-medium text-ink-muted hover:bg-sand-100"
        >
          <Sigma className="size-4" aria-hidden />
          {t.formula}
        </button>
      </div>
      <EditorContent editor={editor} />
      {formula && <FormulaDialog initial={formula.latex} onSave={saveFormula} onClose={() => setFormula(null)} />}
    </div>
  );
}
