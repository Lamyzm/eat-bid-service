/**
 * @module 책임: 공고마다 내가 넣은 값과 방식의 값이 하한에서 떨어진 만큼과 그 결과를 정하고, 고른 값으로 센 건수를 낸다. 낙찰인지와 하한 아래인지는 서버가
 * 정한 것을 그대로 쓴다 — 화면에서 값을 견줘 판정하지 않는다(PDR-0034).
 */
import type {
  MyResultPointsWire,
  MyResultPointWire,
  ValueMethod
} from '@eatbid/contracts/api/v1/me';

import type { JudgedResult } from '@/app/(workspace)/results/_utils/results';

/** 무엇을 넣은 것으로 볼지다. */
export type ValueSide = 'mine' | ValueMethod;

export interface Spot {
  readonly rate: string;
  /** 하한과의 차이(%p)다. 그림 좌표에만 쓴다. */
  readonly gap: number;
  readonly result: JudgedResult;
}

export interface ValueNotice {
  readonly auctionId: string;
  readonly openedAt: string;
  /** 하한에서 낙찰값까지(%p)다. */
  readonly winGap: number;
  readonly mine: Spot;
  readonly replay: Spot;
}

const RANK: Readonly<Record<JudgedResult, number>> = { won: 0, 'above-floor': 1, 'below-floor': 2 };

/** 여러 사업장의 값 가운데 하나를 고른다. 내 값의 대표(`own`)와 같은 규칙이다: 낙찰 → 하한 위(낮은 값) → 하한미달(높은 값). */
function replaySpot({ mine }: MyResultPointWire, floor: number, method: ValueMethod): Spot | null {
  const spots = mine.flatMap(({ methods }): Spot[] => {
    const value = methods?.[method];
    if (value === undefined || value === null || value.belowFloor === null) return [];
    const rate = value.rate.value;
    const above = value.belowFloor ? 'below-floor' : 'above-floor';
    return [{ rate, gap: Number(rate) - floor, result: value.won ? 'won' : above }];
  });
  const [first] = spots.toSorted(
    (left, right) =>
      RANK[left.result] - RANK[right.result] ||
      (left.result === 'below-floor' ? right.gap - left.gap : left.gap - right.gap)
  );
  return first ?? null;
}

const isJudged = (result: string): result is JudgedResult => result in RANK;

/** 하한과 낙찰값, 내 값, 방식의 값이 모두 있는 공고만 견줄 수 있다. 차례는 응답(개찰 이른 순)을 따른다. */
export function valueNotices(
  { rows }: Pick<MyResultPointsWire, 'rows'>,
  method: ValueMethod
): readonly ValueNotice[] {
  return rows.flatMap((point) => {
    const { floor, winning, own, result } = point;
    if (floor === null || winning === null || own === null || !isJudged(result)) return [];
    const base = Number(floor.value);
    const replay = replaySpot(point, base, method);
    if (replay === null) return [];
    return [
      {
        auctionId: point.auctionId,
        openedAt: point.openedAt,
        winGap: Number(winning.value) - base,
        mine: { rate: own.value, gap: Number(own.value) - base, result },
        replay
      }
    ];
  });
}

export function countResults(
  notices: readonly ValueNotice[],
  side: ValueSide
): Readonly<Record<JudgedResult, number>> {
  const counts = { won: 0, 'above-floor': 0, 'below-floor': 0 };
  for (const notice of notices)
    counts[side === 'mine' ? notice.mine.result : notice.replay.result] += 1;
  return counts;
}

/** 가장 늦게 개찰한 낙찰 공고부터다. */
export function latestWon(
  notices: readonly ValueNotice[],
  side: ValueSide,
  limit: number
): readonly { readonly auctionId: string; readonly rate: string }[] {
  return notices
    .map(({ auctionId, mine, replay }) => ({ auctionId, ...(side === 'mine' ? mine : replay) }))
    .filter(({ result }) => result === 'won')
    .slice(-limit)
    .toReversed();
}
