/**
 * @module 책임: 지난 낙찰 조건 칩과 판(기간 라디오·하한율·기초금액 거름)을 그리고 고른 칸을 조건 hook으로 넘긴다. 칸 옆 숫자는 그 칸을 바꾸면
 * 남는 이 학교 공고 수다.
 */
'use client';

import { AWARD_POINT_PERIODS, type AwardPointCondition } from '@eatbid/contracts/api/v1/analysis';

import { formatCount } from '@/shared/lib/number-format';
import { ConditionPanel, type ConditionGroupView } from '@/shared/ui/condition-panel';

import {
  conditionsText,
  countForPeriod,
  countIfToggled,
  filterPast,
  periodText,
  type PastConditions
} from '@/app/(workspace)/auctions/[auctionId]/_past/utils/filter-past';
import type { PastAwardsView } from '@/app/(workspace)/auctions/[auctionId]/_past/utils/past-view';
import { usePastConditions } from '../hooks/use-past-conditions';

function groupsOf(view: PastAwardsView, conditions: PastConditions): readonly ConditionGroupView[] {
  const filters: { readonly value: AwardPointCondition; readonly label: string }[] = [
    ...(view.floorRateText === null
      ? []
      : [{ value: 'floor-rate' as const, label: `하한율 ${view.floorRateText}` }]),
    { value: 'base-amount', label: '기초금액 비슷한 공고(0.5배~2배)' }
  ];
  return [
    {
      id: 'period',
      legend: '기간',
      kind: 'radio',
      rows: AWARD_POINT_PERIODS.map((period) => ({
        value: period,
        label: periodText(period),
        count: countForPeriod(view, conditions, period),
        checked: conditions.period === period
      }))
    },
    {
      id: 'filters',
      legend: '같이 거를 조건',
      kind: 'checkbox',
      rows: filters.map((filter) => ({
        value: filter.value,
        label: filter.label,
        count: countIfToggled(view, conditions, filter.value),
        checked: !conditions.off.includes(filter.value)
      }))
    }
  ];
}

export function PastAwardsConditions({ view }: { readonly view: PastAwardsView }) {
  const { conditions, setPeriod, setCondition } = usePastConditions();
  const shown = filterPast(view, conditions).length;
  return (
    <ConditionPanel
      label={conditionsText(view, conditions)}
      applied={conditions.period !== '12m' || conditions.off.length > 0}
      groups={groupsOf(view, conditions)}
      layout='list'
      align='end'
      footer={`지금 조건 공고 ${formatCount(shown)}`}
      onChange={(change) => {
        if (change.groupId === 'period') {
          if (change.checked) setPeriod(change.value === '6m' ? '6m' : '12m');
          return;
        }
        setCondition(change.value === 'floor-rate' ? 'floor-rate' : 'base-amount', change.checked);
      }}
    />
  );
}
