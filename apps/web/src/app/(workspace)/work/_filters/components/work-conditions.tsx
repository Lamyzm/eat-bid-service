/**
 * @module 책임: 넣을 공고 조건 단추와 그 아래 조건 판(사업장·지역·품목 세 묶음)을 그리고, 넣을 지역을 아직 정하지 않은 사업장 이름 옆에
 * `지역 미정` 표지를 붙이며, 칸을 누르면 어느 축의 무엇을 바꾸는지로 옮겨 알린다.
 */
'use client';

import { customerStateCopy } from '@eatbid/state-words';

import { Badge } from '@/shared/ui/badge';
import {
  ConditionPanel,
  type ConditionChange,
  type ConditionGroupView
} from '@/shared/ui/condition-panel';

import type { ConditionAxis } from '../hooks/use-work-conditions';
import type { ConditionSummary } from '../utils/present-condition-summary';
import type { ConditionGroupId, WorkConditionGroup } from '../utils/present-facets';

const AXIS: Record<ConditionGroupId, ConditionAxis> = {
  business: 'business',
  area: 'area',
  item: 'item'
};

const AREA_UNSET = customerStateCopy('value.area-unset');

/**
 * 지역 미정 사업장 이름 옆 표지다. 넣을 지역을 정하는 화면이 고객 쪽에 없어(운영자가 정함) 링크 없이 둔다. 까닭은 마우스 팁(title)과
 * 숨은 글로 같은 글을 읽는다.
 */
function withAreaUnset(group: WorkConditionGroup): ConditionGroupView {
  return {
    ...group,
    rows: group.rows.map((row) =>
      row.areaUnset
        ? {
            ...row,
            label: (
              // 이름은 다른 사업장처럼 줄을 바꾸고 표지는 이름 끝에 붙는다 — 이름만 말줄임하면 이 두 곳만 이름이 잘린다.
              <span className='min-w-0'>
                {row.label}{' '}
                <Badge variant='kit' title={AREA_UNSET.title} className='ml-0.5 align-middle'>
                  {AREA_UNSET.label}
                  <span className='sr-only'>, {AREA_UNSET.title}</span>
                </Badge>
              </span>
            )
          }
        : row
    )
  };
}

export function WorkConditions({
  summary,
  groups,
  onToggle
}: {
  readonly summary: ConditionSummary;
  readonly groups: readonly WorkConditionGroup[];
  /** 축과 그 축의 모든 칸 값을 함께 준다. */
  readonly onToggle: (
    axis: ConditionAxis,
    all: readonly string[],
    value: string,
    checked: boolean
  ) => void;
}) {
  const onChange = (change: ConditionChange) => {
    const group = groups.find((entry) => entry.id === change.groupId);
    if (group === undefined) return;
    onToggle(
      AXIS[group.id],
      group.rows.map((row) => row.value),
      change.value,
      change.checked
    );
  };
  return (
    <ConditionPanel
      label={summary.label}
      applied={summary.applied}
      groups={groups.map(withAreaUnset)}
      layout='columns'
      footer={summary.footer}
      onChange={onChange}
    />
  );
}
