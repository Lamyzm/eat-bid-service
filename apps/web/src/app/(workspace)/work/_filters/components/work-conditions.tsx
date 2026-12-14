/**
 * @module 책임: 넣을 공고 조건 단추와 그 아래 조건 판(값 받는 곳·값 안 받는 곳·지역·품목 네 묶음)을 그리고, 칸을 누르면 어느 축의 무엇을
 * 바꾸는지로 옮겨 알린다.
 */
'use client';

import {
  ConditionPanel,
  type ConditionChange,
  type ConditionGroupView
} from '@/shared/ui/condition-panel';

import type { ConditionAxis } from '../hooks/use-work-conditions';
import type { ConditionSummary } from '../utils/present-condition-summary';

const AXIS: Record<string, ConditionAxis> = {
  'business-receiving': 'business',
  'business-other': 'business',
  area: 'area',
  item: 'item'
};

export function WorkConditions({
  summary,
  groups,
  onToggle
}: {
  readonly summary: ConditionSummary;
  readonly groups: readonly ConditionGroupView[];
  /** 축과 그 축의 모든 칸 값을 함께 준다. 사업장은 두 묶음을 합친 한 축이다. */
  readonly onToggle: (
    axis: ConditionAxis,
    all: readonly string[],
    value: string,
    checked: boolean
  ) => void;
}) {
  const onChange = (change: ConditionChange) => {
    const axis = AXIS[change.groupId];
    if (axis === undefined) return;
    const all = groups
      .filter((group) => AXIS[group.id] === axis)
      .flatMap((group) => group.rows.map((row) => row.value));
    onToggle(axis, all, change.value, change.checked);
  };
  return (
    <ConditionPanel
      label={summary.label}
      applied={summary.applied}
      groups={groups}
      layout='columns'
      columns={groups.length >= 4 ? 4 : 3}
      footer={summary.footer}
      onChange={onChange}
    />
  );
}
