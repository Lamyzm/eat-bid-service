/**
 * @module 책임: 심화 분석 기간 조건 칩(지난 12달·지난 6달)과 그 판을 그리고, 고른 기간을 주소에 실어 화면을 다시 읽게 한다.
 */
'use client';

import { useQueryStates } from 'nuqs';
import { useTransition } from 'react';

import {
  ANALYSIS_PERIODS,
  ANALYSIS_PERIOD_LABEL as PERIOD_LABEL,
  analysisSearchParsers,
  type AnalysisPeriod
} from '@/shared/lib/analysis-search';
import { formatCount } from '@/shared/lib/number-format';
import { ConditionPanel } from '@/shared/ui/condition-panel';

export interface PeriodCount {
  readonly period: AnalysisPeriod;
  /** 그 기간으로 바꾸면 남는 공고 수다(서버 `facets.periods`·`meta.sampleCount`). */
  readonly count: number;
}

export function PeriodFilter({
  current,
  counts,
  unit
}: {
  readonly current: AnalysisPeriod;
  readonly counts: readonly PeriodCount[];
  /** 판 아래 줄의 셈 대상(`공고`·`낙찰 공고`)이다. */
  readonly unit: string;
}) {
  const [, startTransition] = useTransition();
  // 기간은 서버가 다시 세야 하는 조건이라 주소를 바꿔 화면을 다시 읽는다(shallow 끔). 뒤로 가기가 조건 바꿈마다 쌓이지 않게 바꿔 끼운다.
  const [, setSearch] = useQueryStates(
    { period: analysisSearchParsers.period },
    { shallow: false, history: 'replace', startTransition }
  );
  const now = counts.find((row) => row.period === current)?.count;
  return (
    <ConditionPanel
      label={PERIOD_LABEL[current]}
      applied={current !== '12m'}
      layout='list'
      align='end'
      groups={[
        {
          id: 'period',
          legend: '기간',
          kind: 'radio',
          rows: counts.map((row) => ({
            value: row.period,
            label: PERIOD_LABEL[row.period],
            count: row.count,
            checked: row.period === current
          }))
        }
      ]}
      footer={
        now === undefined ? null : (
          <>
            지금 조건 {unit} <b>{formatCount(now)}</b>
          </>
        )
      }
      onChange={(change) => {
        const period = ANALYSIS_PERIODS.find((value) => value === change.value);
        if (change.checked && period !== undefined) void setSearch({ period });
      }}
    />
  );
}
