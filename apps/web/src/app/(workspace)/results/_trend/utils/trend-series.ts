/** @module 책임: 펼친 `월별 낙찰`의 열 — 달이나 해마다 실제 낙찰과 방식마다의 낙찰, 결과 건수 — 을 기간 집계와 값 방식 집계에서 맞춰 세운다. 견줄 값이 없는 열은 eatbid 숫자를 비운다. */
import type {
  MyResultFiguresWire,
  MyResultPeriodsV1Response,
  MyValueMethodWinsV1Response,
  ValueMethod,
  ValueMethodFiguresWire
} from '@eatbid/contracts/api/v1/me';

import {
  selectedSourceOf,
  type SelectedSource
} from '@/entities/value-method/utils/selected-source';

import { monthNumber, monthTitle } from '@/app/(workspace)/results/_utils/kst-text';
import type { Period } from '@/app/(workspace)/results/_utils/period';

export type TrendUnit = 'month' | 'year';

export interface TrendColumn {
  readonly key: string;
  /** 열 머리의 짧은 글이다: `11월`, `2026`. */
  readonly label: string;
  /** 읽기 도구가 읽는 온 글이다: `2026년 11월`. */
  readonly title: string;
  /** 이 열을 누르면 고를 기간이다. */
  readonly period: Period;
  readonly figures: MyResultFiguresWire;
  /** 비교한 공고가 없는 달이나 해면 null이다. */
  readonly replay: {
    readonly compared: number;
    readonly won: Readonly<Record<ValueMethod, number>>;
  } | null;
}

export interface TrendSeries {
  readonly unit: TrendUnit;
  readonly columns: readonly TrendColumn[];
  readonly won: number;
  /** 구간 전체에서 비교한 공고와 방식마다의 낙찰이다. */
  readonly replay: TrendColumn['replay'];
  /** 확정 리포트가 나온 달이다. */
  readonly reported: ReadonlySet<string>;
  /** 이 구간의 `eatbid 추천`이 어느 방식인가다. 고른 기간의 것과 다를 수 있다. */
  readonly source: SelectedSource;
}

type Methods = MyValueMethodWinsV1Response['methods'];

function replayOf(
  methods: Methods,
  figuresOf: (method: Methods[number]) => ValueMethodFiguresWire | undefined
): TrendColumn['replay'] {
  const won = { selected: 0, k2: 0, b0: 0, v6: 0 };
  let compared = 0;
  for (const row of methods) {
    const figures = figuresOf(row);
    if (figures === undefined) continue;
    won[row.method] = figures.replayWon;
    if (row.method === 'selected') ({ compared } = figures);
  }
  return compared === 0 ? null : { compared, won };
}

export function trendSeries(
  unit: TrendUnit,
  counted: MyResultPeriodsV1Response,
  replayed: Pick<MyValueMethodWinsV1Response, 'methods' | 'selectedSource'>
): TrendSeries {
  const { methods } = replayed;
  const columns: readonly TrendColumn[] =
    unit === 'month'
      ? counted.months.map(({ month, figures }) => ({
          key: month,
          label: `${monthNumber(month)}월`,
          title: monthTitle(month),
          period: { kind: 'month', month },
          figures,
          replay: replayOf(
            methods,
            (row) => row.months.find((entry) => entry.month === month)?.figures
          )
        }))
      : counted.years.map(({ fromMonth, figures }) => {
          const year = fromMonth.slice(0, 4);
          return {
            key: year,
            label: year,
            title: `${year}년`,
            period: { kind: 'year', year },
            figures,
            replay: replayOf(
              methods,
              (row) => row.years?.find((entry) => entry.fromMonth.startsWith(year))?.figures
            )
          };
        });
  return {
    unit,
    columns,
    won: counted.total.figures.won,
    replay: replayOf(methods, ({ figures }) => figures),
    reported: new Set(
      counted.reports.flatMap(({ month, report }) => (report.kind === 'issued' ? [month] : []))
    ),
    source: selectedSourceOf(replayed)
  };
}

/** 가장 큰 막대다. 높이를 이 값으로 나눈다. */
export function tallest(columns: readonly TrendColumn[], method: ValueMethod): number {
  return Math.max(
    1,
    ...columns.map(({ figures, replay }) => Math.max(figures.won, replay?.won[method] ?? 0))
  );
}

/** 고른 기간에 드는 열인가다. 전체 기간이면 어느 열도 짚지 않는다. */
export function isPicked(column: TrendColumn, period: Period): boolean {
  switch (period.kind) {
    case 'month':
      return column.key === period.month;
    case 'year':
      return column.key.startsWith(period.year);
    case 'all':
      return false;
  }
}
