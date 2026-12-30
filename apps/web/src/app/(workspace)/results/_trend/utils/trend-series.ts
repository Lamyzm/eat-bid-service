/**
 * @module 책임: 펼친 `월별 낙찰`의 열 — 달이나 해마다 넣은 공고 전체의 결과 건수와, 값 방식마다 비교한 공고 안에서 센 두 낙찰 — 을 기간 집계와 값 방식 집계에서 맞춰
 * 세운다. 나란한 두 막대는 같은 공고를 센 수이고, 넣은 공고 전체의 낙찰은 표의 줄에만 있다.
 */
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
import { othersNote } from '@/app/(workspace)/results/_utils/results';

export type TrendUnit = 'month' | 'year';

/** 값 방식 하나의 값이 있는 공고 안에서 센 수다. 방식마다 값이 있는 공고가 다를 수 있어 방식마다 따로 갖는다. */
export interface ComparedWins {
  readonly compared: number;
  /** 그 공고에서 내가 실제로 낙찰받은 건수다. */
  readonly actual: number;
  /** 그 방식의 값이었다면 낙찰받았을 건수다. */
  readonly replay: number;
}

type MethodWins = Readonly<Record<ValueMethod, ComparedWins | null>>;

export interface TrendColumn {
  readonly key: string;
  /** 열 머리의 짧은 글이다: `11월`, `2026`. */
  readonly label: string;
  /** 읽기 도구가 읽는 온 글이다: `2026년 11월`. */
  readonly title: string;
  /** 이 열을 누르면 고를 기간이다. */
  readonly period: Period;
  /** 넣은 공고 전체의 결과다. */
  readonly figures: MyResultFiguresWire;
  /** 비교한 공고가 없는 방식은 null이다. */
  readonly methods: MethodWins;
}

export interface TrendSeries {
  readonly unit: TrendUnit;
  readonly columns: readonly TrendColumn[];
  /** 구간 전체의 것이다. */
  readonly methods: MethodWins;
  /** 확정 리포트가 나온 달이다. */
  readonly reported: ReadonlySet<string>;
  /** 이 구간의 `eatbid 추천`이 어느 방식인가다. 고른 기간의 것과 다를 수 있다. */
  readonly source: SelectedSource;
}

/** 넣은 공고 전체의 건수다. 값 방식의 답이 없어도 안다. */
export interface TrendCounts {
  readonly entered: number;
  readonly won: number;
  /** `그 외`에 드는 갈래를 말하는 글이다. 그런 공고가 없으면 null이다. */
  readonly others: string | null;
}

export function trendCounts(unit: TrendUnit, counted: MyResultPeriodsV1Response): TrendCounts {
  const { entered, won } = counted.total.figures;
  const columns = unit === 'month' ? counted.months : counted.years;
  return { entered, won, others: othersNote(columns.map(({ figures }) => figures)) };
}

type Methods = MyValueMethodWinsV1Response['methods'];

function winsOf(
  methods: Methods,
  figuresOf: (method: Methods[number]) => ValueMethodFiguresWire | undefined
): MethodWins {
  const wins: Record<ValueMethod, ComparedWins | null> = {
    selected: null,
    k2: null,
    b0: null,
    v6: null
  };
  for (const row of methods) {
    const figures = figuresOf(row);
    if (figures === undefined || figures.compared === 0) continue;
    const { compared, won, replayWon } = figures;
    wins[row.method] = { compared, actual: won, replay: replayWon };
  }
  return wins;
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
          methods: winsOf(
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
            methods: winsOf(
              methods,
              (row) => row.years?.find((entry) => entry.fromMonth.startsWith(year))?.figures
            )
          };
        });
  return {
    unit,
    columns,
    methods: winsOf(methods, ({ figures }) => figures),
    reported: new Set(
      counted.reports.flatMap(({ month, report }) => (report.kind === 'issued' ? [month] : []))
    ),
    source: selectedSourceOf(replayed)
  };
}

/** 열 머리에 서는 막대의 건수다. `none`은 비교한 공고가 없는 달이나 해다. */
export type TrendBars =
  | { readonly kind: 'pair'; readonly wins: ComparedWins }
  | { readonly kind: 'actual'; readonly actual: number }
  | { readonly kind: 'none' };

/**
 * 고른 방식으로 비교한 공고가 구간에 한 건이라도 있으면 열마다 그 공고 안의 두 낙찰을 견준다. 한 건도 없으면 넣은 공고 전체의 실제 낙찰만 세운다 — 한 그림 안의 막대는 늘 같은
 * 기준으로 센 수다.
 */
export function trendBars(
  { columns, methods }: Pick<TrendSeries, 'columns' | 'methods'>,
  method: ValueMethod
): readonly TrendBars[] {
  return columns.map((column): TrendBars => {
    if (methods[method] === null) return { kind: 'actual', actual: column.figures.won };
    const wins = column.methods[method];
    return wins === null ? { kind: 'none' } : { kind: 'pair', wins };
  });
}

/** 가장 큰 막대다. 높이를 이 값으로 나눈다. */
export function tallest(bars: readonly TrendBars[]): number {
  return Math.max(
    1,
    ...bars.flatMap((bar) => {
      switch (bar.kind) {
        case 'pair':
          return [bar.wins.actual, bar.wins.replay];
        case 'actual':
          return [bar.actual];
        case 'none':
          return [];
      }
    })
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
