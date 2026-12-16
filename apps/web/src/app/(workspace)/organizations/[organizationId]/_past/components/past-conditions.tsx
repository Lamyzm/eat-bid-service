/**
 * @module 책임: 지난 공고 그림 띠의 조건 단추와 판(기간 라디오·하한율 라디오), 좁은 띠의 `⋯` 판에 접어 넣을 같은 판 몸통을 그리고 고른 칸을
 * 조건 hook으로 넘긴다. 칸 옆 숫자는 그 칸을 고르면 남는 이 학교 공고 수다.
 */
'use client';

import { AWARD_POINT_PERIODS } from '@eatbid/contracts/api/v1/analysis';

import { formatCount } from '@/shared/lib/number-format';
import {
  type ConditionChange,
  ConditionPanel,
  ConditionPanelBody,
  type ConditionGroupView
} from '@/shared/ui/condition-panel';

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

function usePastConditionsPanel(view: PastView) {
  const { conditions, setPeriod, setRate } = usePastConditions(view);
  return {
    conditions,
    groups: groupsOf(view, conditions),
    footer: `지금 조건 공고 ${formatCount(filterPast(view, conditions).length)}`,
    onChange: (change: ConditionChange) => {
      if (!change.checked) return;
      if (change.groupId === 'period') setPeriod(change.value === '6m' ? '6m' : '12m');
      else setRate(change.value);
    }
  };
}

export function PastConditionsChip({ view }: { readonly view: PastView }) {
  const { conditions, groups, footer, onChange } = usePastConditionsPanel(view);
  return (
    <ConditionPanel
      label={conditionsText(view, conditions)}
      applied={conditions.rate !== null || conditions.period !== '12m'}
      // 그림 띠의 조건 단추라 걸린 조건이어도 회색이다 — 차트 판에 파랑은 하한 위 내 점뿐이다(사장님 결정 2026-12-16, screen-system §9.6).
      tone='neutral'
      groups={groups}
      layout='list'
      align='start'
      footer={footer}
      onChange={onChange}
    />
  );
}

/** 좁은 그림 띠가 조건 단추를 `⋯` 판에 접어 넣을 때 쓰는 같은 판 몸통이다(§9.6). */
export function PastConditionsBody({ view }: { readonly view: PastView }) {
  const { groups, footer, onChange } = usePastConditionsPanel(view);
  return <ConditionPanelBody groups={groups} layout='list' footer={footer} onChange={onChange} />;
}
