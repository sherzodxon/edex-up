'use client';

import { currentMonth, EXPENSE_CATEGORIES, expenseCreateSchema, formatDateTimeTashkent, formatSum, uz, type ExpenseRow } from '@edex/shared';
import { CrudPage } from '@/components/crud-page';
import { methodOptions, SumLine } from '@/lib/finance';
import { enumOptions } from '@/lib/options';

const t = uz.finance;
const categories = enumOptions(EXPENSE_CATEGORIES, uz.expenseCategory);

export default function ExpensesPage() {
  return (
    <CrudPage<ExpenseRow>
      ledger
      title={uz.nav.expenses}
      createLabel={t.newExpense}
      endpoint="/admin/finance/expenses"
      initialFilters={{ month: currentMonth() }}
      filters={[
        { name: 'month', label: t.month, type: 'month' },
        { name: 'category', label: t.category, options: categories },
      ]}
      showSum={(sum) => <SumLine sum={sum} />}
      fields={[
        { name: 'category', label: t.category, type: 'select', options: categories },
        { name: 'amount', label: t.amount, type: 'money' },
        { name: 'method', label: t.method, type: 'select', options: methodOptions },
        { name: 'spentAt', label: t.spentAt, type: 'datetime-local', hint: t.nowHint },
        { name: 'note', label: t.note },
      ]}
      defaults={{ category: 'OTHER', method: 'CASH' }}
      createSchema={expenseCreateSchema}
      columns={[
        { label: t.spentAt, render: (e) => formatDateTimeTashkent(e.spentAt), className: 'whitespace-nowrap' },
        { label: t.category, render: (e) => uz.expenseCategory[e.category] },
        { label: t.amount, render: (e) => <b>{formatSum(e.amount)}</b>, className: 'whitespace-nowrap' },
        { label: t.method, render: (e) => uz.paymentMethod[e.method] },
        { label: t.note, render: (e) => e.voidReason ?? e.note ?? '' },
      ]}
    />
  );
}
