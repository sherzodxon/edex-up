import { uz } from '@edex/shared';

const cx = (...c: (string | false | undefined)[]) => c.filter(Boolean).join(' ');

/** Asosiy loader: varaqlanayotgan kitob (globals.css `book-*`) */
export function BookLoader() {
  return (
    <span className="book" aria-hidden>
      <span className="book-page" />
      <span className="book-page" />
      <span className="book-page" />
    </span>
  );
}

/** Tugma va maydon ichidagi kichik loader — matn rangida uchta nuqta */
export function DotsLoader({ className }: { className?: string }) {
  return (
    <span role="status" aria-label={uz.common.loading} className={cx('inline-flex shrink-0 items-center justify-center gap-[3px]', className)}>
      <span className="dot" />
      <span className="dot" />
      <span className="dot" />
    </span>
  );
}

const Bar = ({ className }: { className: string }) => <div className={cx('sk rounded-md', className)} />;
const WIDTHS = ['w-3/5', 'w-2/5', 'w-1/2', 'w-1/3', 'w-3/5', 'w-2/5'];
const box = 'rounded-(--radius-card) bg-white p-4 ring-1 ring-sand-200';
const range = (n: number) => Array.from({ length: n }, (_, i) => i);

function Rows({ n = 6 }: { n?: number }) {
  return (
    <div className="divide-y divide-sand-100">
      {range(n).map((i) => (
        <div key={i} className="flex items-center gap-3 px-4 py-3">
          <div className="sk size-9 shrink-0 rounded-full" />
          <div className="min-w-0 flex-1 space-y-2">
            <Bar className={cx('h-3.5', WIDTHS[i % 6])} />
            <Bar className="h-2.5 w-1/4" />
          </div>
          <Bar className="h-6 w-16 max-sm:hidden" />
        </div>
      ))}
    </div>
  );
}

const Cards = ({ n = 6 }: { n?: number }) => (
  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
    {range(n).map((i) => (
      <div key={i} className={cx(box, 'space-y-3')}>
        <Bar className={cx('h-4', WIDTHS[i % 6])} />
        <Bar className="h-3 w-4/5" />
        <Bar className="h-3 w-1/2" />
      </div>
    ))}
  </div>
);

const Stats = () => (
  <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
    {range(4).map((i) => (
      <div key={i} className={cx(box, 'space-y-3')}>
        <div className="sk size-9 rounded-xl" />
        <Bar className="h-6 w-1/2" />
        <Bar className="h-2.5 w-3/4" />
      </div>
    ))}
  </div>
);

const KINDS = {
  /** kartadagi ro'yxat yoki jadval */
  table: () => (
    <div className="overflow-hidden rounded-(--radius-card) bg-white ring-1 ring-sand-200">
      <Rows />
    </div>
  ),
  /** o'z kartasi ichida (oyna, jadval) */
  rows: () => <Rows n={4} />,
  cards: () => <Cards />,
  stats: () => (
    <div className="space-y-4">
      <Stats />
      <div className="overflow-hidden rounded-(--radius-card) bg-white ring-1 ring-sand-200">
        <Rows n={4} />
      </div>
    </div>
  ),
  /** bitta narsa sahifasi: sarlavha, tablar, kontent */
  detail: () => (
    <div className="space-y-4">
      <Bar className="h-8 w-56" />
      <div className="flex gap-2">
        {range(4).map((i) => (
          <Bar key={i} className="h-9 w-20" />
        ))}
      </div>
      <div className={cx(box, 'space-y-3')}>
        {range(5).map((i) => (
          <Bar key={i} className={cx('h-3.5', WIDTHS[i])} />
        ))}
      </div>
    </div>
  ),
  form: () => (
    <div className={cx(box, 'max-w-xl space-y-4')}>
      {range(3).map((i) => (
        <div key={i} className="space-y-2">
          <Bar className="h-3 w-24" />
          <Bar className="h-10 w-full" />
        </div>
      ))}
    </div>
  ),
  /** matn (konspekt) */
  text: () => (
    <div className="space-y-3 py-2">
      {['w-1/3', 'w-full', 'w-11/12', 'w-4/5', 'w-full', 'w-2/3'].map((w, i) => (
        <Bar key={i} className={cx('h-3.5', w)} />
      ))}
    </div>
  ),
  chat: () => (
    <div className="space-y-3 p-4">
      {['w-1/2', 'w-1/3 ml-auto', 'w-2/5', 'w-1/2 ml-auto', 'w-1/4'].map((w, i) => (
        <div key={i} className={cx('sk h-11 rounded-2xl', w)} />
      ))}
    </div>
  ),
  /** xona x soat, doska */
  board: () => (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 lg:grid-cols-4">
      {range(4).map((i) => (
        <div key={i} className={cx('space-y-2 rounded-2xl bg-sand-100/60 p-3', i > 0 && 'max-sm:hidden')}>
          <Bar className="h-4 w-1/2" />
          {range(3).map((j) => (
            <div key={j} className={cx(box, 'space-y-2')}>
              <Bar className={cx('h-3.5', WIDTHS[(i + j) % 6])} />
              <Bar className="h-2.5 w-1/2" />
            </div>
          ))}
        </div>
      ))}
    </div>
  ),
};

/**
 * Yuklanayotgan sahifa o'rnidagi placeholder: kelayotgan kontent shaklida, yaltirab turadi.
 * 150 ms kechikib chiqadi — tez javobda miltillamaydi.
 */
export function Skeleton({ kind = 'table' }: { kind?: keyof typeof KINDS }) {
  return (
    <div role="status" className="sk-in">
      <span className="sr-only">{uz.common.loading}</span>
      <div aria-hidden>{KINDS[kind]()}</div>
    </div>
  );
}
