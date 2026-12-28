'use client';

import { COIN_RULE_KINDS, coinRuleCreateSchema, coinRuleUpdateSchema, uz, type CoinRule } from '@edex/shared';
import { CoinSettingsCard } from '@/components/coin-settings';
import { CrudPage } from '@/components/crud-page';
import { Badge } from '@/components/ui';
import { enumOptions } from '@/lib/options';

const t = uz.coins;
const kinds = enumOptions(COIN_RULE_KINDS, uz.coinRuleKind);

function threshold(r: CoinRule) {
  if (r.minPercent === null) return null;
  if (r.kind === 'GRADE') return `${r.minPercent}+`;
  if (r.kind === 'PAYMENT_ON_TIME') return t.dueDayShort(r.minPercent);
  return r.kind === 'EXAM_RESULT' || r.kind === 'HOMEWORK_RESULT' ? `${r.minPercent}%+` : null;
}

export default function CoinRulesPage() {
  return (
    <>
      <CrudPage<CoinRule>
        title={t.rules}
        createLabel={t.newRule}
        endpoint="/admin/coins/rules"
        fields={[
          { name: 'name', label: t.ruleName },
          { name: 'kind', label: t.ruleKind, type: 'select', options: kinds },
          { name: 'amount', label: t.amount, type: 'number', hint: t.amountHint },
          { name: 'minPercent', label: t.minGrade, type: 'number', hint: t.minHint, when: (v) => v.kind === 'GRADE' },
          { name: 'minPercent', label: t.minScore, type: 'number', hint: t.minHint, when: (v) => v.kind === 'EXAM_RESULT' || v.kind === 'HOMEWORK_RESULT' },
          { name: 'minPercent', label: t.dueDay, type: 'number', hint: t.dueDayHint, when: (v) => v.kind === 'PAYMENT_ON_TIME' },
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
            render: (r) => [uz.coinRuleKind[r.kind], threshold(r)].filter(Boolean).join(' · '),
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
      <CoinSettingsCard />
    </>
  );
}
