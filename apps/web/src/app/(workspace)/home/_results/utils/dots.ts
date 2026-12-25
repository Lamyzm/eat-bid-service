/**
 * @module 책임: 이번 달 공고 한 건이 점 하나일 때의 차례와 자리를 정한다 — 달력 하루 안에서 몇째 점인가, 칸의 네모 그림에서 몇째 네모인가. 두 그림의 차례가
 * 같아야 칸을 여닫을 때 점이 자기 개찰일로 오간다(#1289).
 */
import { openedCount, type MonthDays, type ResultFigures } from './month-results';
import type { WaffleMark } from './waffle';

export interface DotGrid {
  readonly columns: number;
  readonly rows: number;
}

/** 점 사이를 1로 둔 점의 지름이다. */
export const DOT_SIZE = 0.76;
/** 한 줄이 열 개, 열다섯 개, 스무 개여야 줄 수만 보고도 건수를 어림한다. */
const COLUMNS = [10, 15, 20] as const;
/** 점 묶음의 높이가 폭의 이만큼을 넘지 않는다. 넘으면 노트북의 달력 칸에서 날짜와 건수를 밀어낸다. 하루 120건(스무 개씩 여섯 줄)까지 든다. */
const TALLEST = 0.3;

/** 한 달의 모든 날이 같은 격자를 쓴다. 점의 크기가 같아야 어느 날에 많았는지 눈으로 견준다. 점으로 그리기에 많은 달이면 null이다. */
export function dayGrid(days: MonthDays): DotGrid | null {
  const most = Math.max(0, ...days.map(({ figures }) => openedCount(figures)));
  if (most === 0) return null;
  const grids = COLUMNS.map((columns) => ({ columns, rows: Math.ceil(most / columns) }));
  return grids.find(({ columns, rows }) => rows / columns <= TALLEST) ?? null;
}

/** 점 사이를 1로 둔 격자 전체의 크기다. 끝 점의 바깥 가장자리까지다. */
export function dotsBox({ columns, rows }: DotGrid) {
  return { width: columns - 1 + DOT_SIZE, height: rows - 1 + DOT_SIZE };
}

/** 격자의 `nth`째 점의 한가운데다. 첫 점의 왼쪽 위 끝이 0이다. */
export function dotCenter({ columns }: DotGrid, nth: number): readonly [x: number, y: number] {
  return [(nth % columns) + DOT_SIZE / 2, Math.floor(nth / columns) + DOT_SIZE / 2];
}

export interface ResultRun {
  readonly mark: WaffleMark;
  /** 그날의 몇째 점부터인가다. */
  readonly start: number;
  readonly count: number;
}

/** 하루의 점을 결과끼리 모은 차례다. 네모 그림과 범례의 차례와 같고, 없는 결과는 뺀다. */
export function dayRuns({ won, aboveFloor, belowFloor }: ResultFigures): readonly ResultRun[] {
  const runs: readonly ResultRun[] = [
    { mark: 'won', start: 0, count: won },
    { mark: 'above', start: won, count: aboveFloor },
    { mark: 'below', start: won + aboveFloor, count: belowFloor }
  ];
  return runs.filter(({ count }) => count > 0);
}

export interface MonthDot {
  readonly mark: WaffleMark;
  readonly day: string;
  /** 그날의 몇째 점인가다. */
  readonly nth: number;
}

/** 네모 그림(`waffleMarks`)의 차례대로 늘어놓은 이번 달의 점이다. 결과끼리 모으고 그 안에서는 날짜 차례다. */
export function monthDots(days: MonthDays): readonly MonthDot[] {
  const runs = days.flatMap(({ day, figures }) => dayRuns(figures).map((run) => ({ day, ...run })));
  return (['won', 'above', 'below'] as const).flatMap((wanted) =>
    runs
      .filter(({ mark }) => mark === wanted)
      .flatMap(({ mark, day, start, count }) =>
        Array.from({ length: count }, (_, index) => ({ mark, day, nth: start + index }))
      )
  );
}
