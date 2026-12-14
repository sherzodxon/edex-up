'use client';

import { COIN_RULE_KINDS, coinRuleCreateSchema, coinRuleUpdateSchema, uz, type CoinRule } from '@edex/shared';
import { CrudPage } from '@/components/crud-page';
import { Badge } from '@/components/ui';
import { enumOptions } from '@/lib/options';

const t = uz.coins;
const kinds = enumOptions(COIN_RULE_KINDS, uz.coinRuleKind);

export default function CoinRulesPage() {
  return (
    <CrudPage<CoinRule>
      title={t.rules}
      createLabel={t.newRule}
      endpoint="/admin/coins/rules"
      fields={[
        { name: 'name', label: t.ruleName },
        { name: 'kind', label: t.ruleKind, type: 'select', options: kinds },
        { name: 'amount', label: t.amount, type: 'number', hint: t.amountHint },
        { name: 'minPercent', label: t.minPercent, type: 'number', hint: t.minPercentHint },
        { name: 'isActive', label: uz.fields.isActive, type: 'checkbox' },
      ]}
      defaults={{ kind: 'MANUAL', isActive: true }}
      createSchema={coinRuleCreateSchema}
      updateSchema={coinRuleUpdateSchema}
      toForm={(r) => ({ name: r.name, kind: r.kind, amount: String(r.amount), minPercent: r.minPercent === null ? '' : String(r.minPercent), isActive: r.isActive })}
      columns={[
        { label: t.ruleName, render: (r) => <span className="font-medium">{r.name}</span> },
        {
          label: t.ruleKind,
          render: (r) =>
            r.minPercent === null ? uz.coinRuleKind[r.kind] : `${uz.coinRuleKind[r.kind]} · ${r.minPercent}${r.kind === 'GRADE' ? '' : '%'}+`,
        },
        {
          label: t.amount,
          render: (r) => (
            <b className={r.amount < 0 ? 'text-alert-600' : 'text-brand-700'}>
              {r.amount > 0 ? '+' : ''}
              {r.amount}
            </b>
          ),
        },
        { label: uz.fields.status, render: (r) => <Badge tone={r.isActive ? 'green' : 'slate'}>{r.isActive ? uz.common.active : uz.common.inactive}</Badge> },
      ]}
    />
  );
}
