/**
 * @module 책임: 지난 공고 그림 띠의 조건 단추와 판(기간 라디오·하한율 라디오)을 그리고 고른 칸을 조건 hook으로 넘긴다. 칸 옆 숫자는 그 칸을 고르면 남는
 * 이 학교 공고 수다.
 */
'use client';

import { AWARD_POINT_PERIODS } from '@eatbid/contracts/api/v1/analysis';

import { formatCount } from '@/shared/lib/number-format';
import { ConditionPanel, type ConditionGroupView } from '@/shared/ui/condition-panel';

import type { PastView } from '@/app/(workspace)/organizations/[organizationId]/_utils/school-view';
import { usePastConditions } from '../hooks/use-past-conditions';
import { conditionsText, filterPast, periodText, type PastConditions } from '../utils/filter-past';

function groupsOf(view: PastView, conditions: PastConditions): readonly ConditionGroupView[] {
  const period: ConditionGroupView = {
    id: 'period',
    legend: '기간',
    kind: 'radio',
    rows: AWARD_POINT_PERIODS.map((value) => ({
      value,
      label: `지난 ${periodText(value)}`,
      count: filterPast(view, { ...conditions, period: value }).length,
      checked: conditions.period === value
    }))
  };
  if (view.rates.length === 0) return [period];
  return [
    period,
    {
      id: 'rate',
      legend: '낙찰하한율',
      kind: 'radio',
      rows: view.rates.map((rate) => ({
        value: rate.value,
        label: rate.text,
        count: filterPast(view, { ...conditions, rate: rate.value }).length,
        checked: conditions.rate === rate.value
      }))
    }
  ];
}

export function PastConditionsChip({ view }: { readonly view: PastView }) {
  const { conditions, setPeriod, setRate } = usePastConditions(view);
  return (
    <ConditionPanel
      label={conditionsText(view, conditions)}
      applied={conditions.rate !== null || conditions.period !== '12m'}
      // 그림 띠의 조건 단추라 걸린 조건이어도 회색이다 — 차트 판에 파랑은 하한 위 내 점뿐이다(사장님 결정 2026-12-16, screen-system §9.6).
      tone='neutral'
      groups={groupsOf(view, conditions)}
      layout='list'
      align='start'
      footer={`지금 조건 공고 ${formatCount(filterPast(view, conditions).length)}`}
      onChange={(change) => {
        if (!change.checked) return;
        if (change.groupId === 'period') setPeriod(change.value === '6m' ? '6m' : '12m');
        else setRate(change.value);
      }}
    />
  );
}
