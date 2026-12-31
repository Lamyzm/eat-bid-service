/**
 * @module 책임: `낙찰 근처` 칸에 무엇을 견주어 적고 어느 높이에 둘지 정한다. 하한, 낙찰, 견줄 업체, eatbid 추천이 낙찰에서 몇 원 떨어졌는지를 말한다. 너무 먼
 * 값은 범위에서 빼고 끝에 방향만 남긴다.
 */
import type { Rect } from '@/app/(workspace)/openings/_utils/brush';
import { clampTo } from '@/app/(workspace)/openings/_utils/easing';

import type { Replay } from './replay-model';
import { wonGap, wonText, type Won } from './won';

export type NearKind = 'floor' | 'award' | 'compared' | 'recommended';

export interface NearRow {
  readonly kind: NearKind;
  readonly name: string;
  /** 낙찰은 금액이고 나머지는 낙찰과의 차이다. */
  readonly amount: string;
  readonly mine: boolean;
  /** 표시의 높이와 글의 높이다. 글끼리 겹치지 않게 벌리면 서로 다르다. */
  readonly markY: number;
  readonly textY: number;
  /** 이 칸의 범위를 벗어난 쪽이다. */
  readonly beyond: 'above' | 'below' | null;
}

export interface NearPanel {
  readonly box: Rect;
  /** 칸이 넓혀 보이는 기초금액 대비 %의 범위다. */
  readonly low: number;
  readonly high: number;
  readonly rows: readonly NearRow[];
}

interface Fact {
  readonly kind: NearKind;
  readonly name: string;
  readonly percent: number;
  readonly won: Won | null;
  readonly mine: boolean;
  /** 같은 높이에 있을 때의 차례다. */
  readonly order: number;
}

const ROW = 50;
const PAD = { rows: -8, box: 84, top: 58 };
const TEXT_GAP = 45;
/** 견주는 값까지 이보다 멀면 하한과 낙찰만 넓힌다. */
const FARTHEST = 3;
/** 하한과 낙찰이 이보다 붙으면 한데 붙어 보인다. */
const LEAST_APART = { points: 0.03, pixels: 5 };

export function nearPanelOf(
  replay: Replay,
  {
    x,
    width,
    unit,
    heightOf,
    bounds
  }: {
    readonly x: number;
    readonly width: number;
    readonly unit: number;
    readonly heightOf: (percent: number) => number;
    /** 칸이 넘지 않을 위와 아래다. */
    readonly bounds: { readonly top: number; readonly bottom: number };
  }
): NearPanel | null {
  const { winner } = replay;
  if (winner === null) return null;
  const facts = factsOf(replay);
  const inner = (facts.length * ROW + PAD.rows) * unit;
  const height = inner + PAD.box * unit;
  const y = clampTo(
    heightOf(winner.rate.percent) - height / 2,
    bounds.top,
    Math.max(bounds.top, bounds.bottom - height)
  );
  const start = y + PAD.top * unit;
  const { low, high } = rangeOf(facts, inner / unit);
  const at = (percent: number) => start + ((high - percent) / (high - low)) * inner;
  const rows = facts.map((fact) => {
    const markY = at(fact.percent);
    if (markY < start - 1) return { fact, beyond: 'above', markY: start - 10 * unit } as const;
    if (markY > start + inner + 1)
      return { fact, beyond: 'below', markY: start + inner + 8 * unit } as const;
    return { fact, beyond: null, markY } as const;
  });
  const sorted = rows.toSorted(
    (left, right) =>
      rankOf(left.beyond) - rankOf(right.beyond) ||
      left.markY - right.markY ||
      left.fact.order - right.fact.order
  );
  const texts = spread(
    sorted.map(({ markY }) => markY),
    {
      least: Math.min(TEXT_GAP * unit, (inner + 4 * unit) / Math.max(1, facts.length - 1)),
      top: start + 2 * unit,
      bottom: start + inner - 2 * unit
    }
  );
  return {
    box: { x, y, width, height },
    low,
    high,
    rows: sorted.map(({ fact, beyond, markY }, index) => ({
      kind: fact.kind,
      name: fact.name,
      amount: fact.kind === 'award' ? amountOf(fact.won) : gapOf(fact.won, winner.won),
      mine: fact.mine,
      markY,
      textY: texts[index] ?? markY,
      beyond
    }))
  };
}

/** 칸보다 위의 값, 칸 안의 값, 칸보다 아래의 값 차례로 선다. */
const rankOf = (beyond: NearRow['beyond']): number => ['above', null, 'below'].indexOf(beyond);

function factsOf({ floor, winner, mine, runnerUp, recommended }: Replay): readonly Fact[] {
  if (winner === null) return [];
  const lost = mine !== null && !winner.mine ? mine.top : null;
  const compared = lost ?? runnerUp?.bid ?? null;
  return [
    {
      kind: 'floor',
      name: '하한',
      percent: floor.rate.percent,
      won: floor.won,
      mine: false,
      order: 3
    },
    {
      kind: 'award',
      name: '낙찰',
      percent: winner.rate.percent,
      won: winner.won,
      mine: false,
      order: 1
    },
    ...(compared === null
      ? []
      : [
          {
            kind: 'compared',
            name: lost === null ? (runnerUp?.place ?? '') : '내 값',
            percent: compared.rate.percent,
            won: compared.won,
            mine: compared.mine,
            order: lost?.belowFloor === true ? 4 : 0
          } as const
        ]),
    ...(recommended === null
      ? []
      : [
          {
            kind: 'recommended',
            name: 'eatbid 추천',
            percent: recommended.percent,
            won: recommended.won,
            mine: false,
            order: 2
          } as const
        ])
  ];
}

const amountOf = (won: Won | null): string => (won === null ? '' : wonText(won));

/** 금액을 관측하지 못한 값은 차이를 비운다. */
function gapOf(won: Won | null, award: Won | null): string {
  if (won === null || award === null) return '';
  if (won === award) return '같은 금액';
  return `${won > award ? '+' : '\u2212'}${wonText(wonGap(won, award))}`;
}

/** 하한부터 견주는 값까지다. 하한과 낙찰이 한데 붙을 만큼 멀면 견주는 값은 범위에서 뺀다. */
function rangeOf(facts: readonly Fact[], inner: number): { low: number; high: number } {
  const percentOf = (kind: NearKind) => facts.find((fact) => fact.kind === kind)?.percent;
  const [floor = 0, award = 0, compared] = [
    percentOf('floor'),
    percentOf('award'),
    percentOf('compared')
  ];
  const values = [floor, award];
  if (compared !== undefined) {
    const all = Math.max(...values, compared) - Math.min(...values, compared);
    const apart = Math.abs(award - floor);
    const legible = apart < LEAST_APART.points || (apart / all) * inner >= LEAST_APART.pixels;
    if (all <= FARTHEST && legible) values.push(compared);
  }
  const [low, high] = [Math.min(...values), Math.max(...values)];
  if (high - low >= LEAST_APART.points) return { low, high };
  const middle = (low + high) / 2;
  return { low: middle - LEAST_APART.points / 2, high: middle + LEAST_APART.points / 2 };
}

const ROUNDS = 40;

/** 가까운 글끼리 서로 밀어 벌린다. 위와 아래 끝을 넘지 않는다. */
function spread(
  heights: readonly number[],
  { least, top, bottom }: { readonly least: number; readonly top: number; readonly bottom: number }
): readonly number[] {
  const moved = [...heights];
  const last = moved.length - 1;
  for (let round = 0; round < ROUNDS; round++) {
    for (let index = 1; index <= last; index++) {
      const push = (least - ((moved[index] ?? 0) - (moved[index - 1] ?? 0))) / 2;
      if (push <= 0) continue;
      moved[index] = (moved[index] ?? 0) + push;
      moved[index - 1] = (moved[index - 1] ?? 0) - push;
    }
    moved[0] = Math.max(top, moved[0] ?? top);
    moved[last] = Math.min(bottom, moved[last] ?? bottom);
  }
  return moved;
}
