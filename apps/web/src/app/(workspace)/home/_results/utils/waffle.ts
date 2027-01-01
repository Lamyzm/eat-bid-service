/**
 * @module 책임: 이번 달 공고를 한 칸에 하나씩 채운 네모 그림의 칸 차례와 열 수를 정한다. 칸을 정사각형으로 두고 자리에 가장 크게 넣는 열 수는 자리의
 * 가로세로 비에 달렸으므로, 비율 몇 가지의 열 수를 미리 셈해 두고 CSS가 자리에 맞는 하나를 고른다 — 폭을 재지 않아 서버가 그린 첫 화면부터 맞다.
 */
import type { ResultFigures } from './month-results';

export type WaffleMark = 'won' | 'above' | 'below';

export function waffleMarks(figures: ResultFigures): readonly WaffleMark[] {
  return [
    ...Array.from({ length: figures.won }, () => 'won' as const),
    ...Array.from({ length: figures.aboveFloor }, () => 'above' as const),
    ...Array.from({ length: figures.belowFloor }, () => 'below' as const)
  ];
}

/**
 * 새 결과로 늘어난 네모의 자리다. 결과끼리 모아 그리므로 낙찰이 하나 늘면 뒤의 네모가 한 칸씩 밀린다. 밀린 것까지 움직이면 무엇이 늘었는지 보이지 않아,
 * 늘어난 결과의 끝에서 늘어난 만큼만 고른다.
 */
export function filledPlaces(before: ResultFigures, after: ResultFigures): ReadonlySet<number> {
  const ends = [
    { end: after.won, more: after.won - before.won },
    { end: after.won + after.aboveFloor, more: after.aboveFloor - before.aboveFloor },
    {
      end: after.won + after.aboveFloor + after.belowFloor,
      more: after.belowFloor - before.belowFloor
    }
  ];
  return new Set(
    ends.flatMap(({ end, more }) =>
      Array.from({ length: Math.max(0, more) }, (_, index) => end - 1 - index)
    )
  );
}

/**
 * 자리의 가로/세로 비를 백분율로 적었다(`150`은 1.5:1). `waffle.css`의 container 조건과 짝이다. 이웃한 둘의 차이만큼 칸이 옆으로 넓어지므로 촘촘히 둔다.
 */
export const WAFFLE_RATIOS = [
  100, 125, 150, 180, 215, 260, 310, 370, 440, 530, 640, 770, 920, 1100, 1350, 1650, 2000
] as const;

export interface WaffleGrid {
  readonly columns: number;
  readonly rows: number;
}

/**
 * `width : height`가 `ratio : 1`인 자리에 정사각형 `count`개를 가장 크게 넣는 열과 줄 수다. 줄 수가 같으면 마지막 줄이 절반 넘게 차는 열 수를 고른다. 몇 개만 남은 줄은 덜 그린
 * 그림처럼 보인다. 그래서 모자란 폭은 네모가 옆으로 넓어져 메운다(`waffle.css`).
 */
export function waffleGrid(count: number, ratio: number): WaffleGrid {
  if (count === 0) return { columns: 1, rows: 1 };
  let best: WaffleGrid & { readonly side: number } = { columns: count, rows: 1, side: 0 };
  for (let columns = 1; columns <= count; columns += 1) {
    const rows = Math.ceil(count / columns);
    const side = Math.min(ratio / columns, 1 / rows);
    // 자리는 이 비보다 넓을 수 있어 크기가 같으면 줄이 적은 쪽이 낫다.
    if (side >= best.side) best = { columns, rows, side };
  }
  const { columns, rows } = best;
  const halfFilled = Math.floor(count / (rows - 0.5));
  return { columns: Math.max(Math.ceil(count / rows), Math.min(columns, halfFilled)), rows };
}

/** 네모가 이보다 많으면 네모가 작아지므로 사이도 좁힌다. */
const DENSE = 200;

export interface WaffleLayout {
  /** 비율마다의 열과 줄 수를 싣는 CSS 변수다(`--c440`·`--r440`은 4.4:1 자리의 것이다). */
  readonly variables: Readonly<Record<string, number>>;
  readonly isDense: boolean;
  /** 네모가 서는 자리가 달라질 때만 바뀌는 글자다. */
  readonly key: string;
}

export function waffleLayout(count: number): WaffleLayout {
  const variables = Object.fromEntries(
    WAFFLE_RATIOS.flatMap((ratio) => {
      const { columns, rows } = waffleGrid(count, ratio / 100);
      return [
        [`--c${ratio}`, columns],
        [`--r${ratio}`, rows]
      ];
    })
  );
  const isDense = count > DENSE;
  return { variables, isDense, key: [isDense, ...Object.values(variables)].join() };
}
