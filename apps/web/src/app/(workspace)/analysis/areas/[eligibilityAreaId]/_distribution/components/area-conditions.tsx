/**
 * @module 책임: 지역 상세 조건 단추와 그 판(기간·하한율·기초금액 범위, 한 줄 목록 꼴)을 그린다. 줄 옆 숫자는 그 칸을 고르면 남는 공고 수이고
 * 서버 `facets`가 센 것이다. 축마다 값 하나만 고른다.
 */
'use client';

import type { AreaBaseAmountBand } from '@eatbid/contracts/api/v1/analysis';

import { formatCount } from '@/shared/lib/number-format';
import {
  ConditionPanel,
  ConditionPanelBody,
  type ConditionChange,
  type ConditionGroupView
} from '@/shared/ui/condition-panel';

import type { AnalysisPeriod } from '@/shared/lib/analysis-search';
import { useAreaConditions } from '../hooks/use-area-conditions';
import type { ConditionRowModel, ConditionsView } from '../utils/present-conditions';

const rowsOf = (rows: readonly ConditionRowModel[]) =>
  rows.map((row) => ({
    value: row.value === '' ? 'all' : row.value,
    label: row.label,
    count: row.count,
    checked: row.checked
  }));

function useConditionModel(view: ConditionsView) {
  const { pending, setSearch } = useAreaConditions();
  const groups: ConditionGroupView[] = [
    { id: 'period', legend: '기간', kind: 'radio', rows: rowsOf(view.periods) },
    // 하한율 칸이 없는 지역(관측된 하한율이 없음)은 묶음을 두지 않는다.
    ...(view.floorRates.length > 1
      ? [{ id: 'floor', legend: '하한율', kind: 'radio' as const, rows: rowsOf(view.floorRates) }]
      : []),
    { id: 'band', legend: '기초금액', kind: 'radio', rows: rowsOf(view.bands) }
  ];
  const onChange = ({ groupId, value }: ConditionChange) => {
    const next = value === 'all' ? null : value;
    if (groupId === 'period') void setSearch({ period: value as AnalysisPeriod });
    else if (groupId === 'floor') void setSearch({ floor: next });
    else void setSearch({ band: next as AreaBaseAmountBand | null });
  };
  return { pending, groups, onChange, footer: `지금 조건 공고 ${formatCount(view.sampleCount)}` };
}

export function AreaConditions({ view }: { readonly view: ConditionsView }) {
  const model = useConditionModel(view);
  return (
    <div aria-busy={model.pending}>
      <ConditionPanel
        label={view.label}
        applied={view.changed}
        tone='neutral'
        align='end'
        layout='list'
        groups={model.groups}
        footer={model.footer}
        onChange={model.onChange}
      />
    </div>
  );
}

/** 좁은 그림 띠가 조건 단추를 `⋯` 판에 접어 넣을 때 쓰는 몸통이다. */
export function AreaConditionsBody({ view }: { readonly view: ConditionsView }) {
  const model = useConditionModel(view);
  return (
    <div aria-busy={model.pending}>
      <ConditionPanelBody
        layout='list'
        groups={model.groups}
        footer={model.footer}
        onChange={model.onChange}
      />
    </div>
  );
}
