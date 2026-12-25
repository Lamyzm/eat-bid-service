/** @module 책임: 공고 결과를 화면이 부르는 이름과, 넣은 공고를 이루는 결과 갈래마다의 건수와 비율을 정한다. 셈은 서버가 한 것을 그대로 쓴다. */
import type { MyResultFiguresWire, ResultAuctionRowWire } from '@eatbid/contracts/api/v1/me';

export type AuctionResult = ResultAuctionRowWire['result'];

export const RESULT_NAME: Readonly<Record<AuctionResult, string>> = {
  won: '낙찰',
  'above-floor': '하한 위',
  'below-floor': '하한미달',
  failed: '유찰',
  unknown: '결과 모름',
  'roster-pending': '명단 나오기 전'
};

export type ResultCounts = Pick<
  MyResultFiguresWire,
  'won' | 'aboveFloor' | 'belowFloor' | 'failed' | 'unknown' | 'rosterPending'
>;

const COUNT_OF: Readonly<Record<AuctionResult, (counts: ResultCounts) => number>> = {
  won: ({ won }) => won,
  'above-floor': ({ aboveFloor }) => aboveFloor,
  'below-floor': ({ belowFloor }) => belowFloor,
  failed: ({ failed }) => failed,
  unknown: ({ unknown }) => unknown,
  'roster-pending': ({ rosterPending }) => rosterPending
};

/** 내 값과 하한, 낙찰값으로 정해지는 세 갈래다. 0건이어도 늘 적는다. */
export const JUDGED = ['won', 'above-floor', 'below-floor'] as const;
export type JudgedResult = (typeof JUDGED)[number];

/** 내 값으로 정해지지 않는 갈래다. 있을 때만 적는다 — 빠뜨리면 갈래의 합이 넣은 공고 수보다 작다. */
export const UNJUDGED = ['roster-pending', 'failed', 'unknown'] as const;
type UnjudgedResult = (typeof UNJUDGED)[number];

export interface ResultPart {
  readonly result: AuctionResult;
  readonly name: string;
  readonly count: number;
  /** 넣은 공고에서 차지하는 몫이다(0~1). */
  readonly share: number;
}

/** 여섯 갈래의 합은 `entered`다(`myResultFiguresSchema`). */
export function resultParts(
  counts: ResultCounts & Pick<MyResultFiguresWire, 'entered'>
): readonly ResultPart[] {
  return [...JUDGED, ...unjudgedIn([counts])].map((result) => {
    const count = countOf(counts, result);
    return {
      result,
      name: RESULT_NAME[result],
      count,
      share: counts.entered === 0 ? 0 : count / counts.entered
    };
  });
}

export function countOf(counts: ResultCounts, result: AuctionResult): number {
  return COUNT_OF[result](counts);
}

/** 여러 줄 가운데 한 곳에라도 있는 갈래다. */
function unjudgedIn(all: readonly ResultCounts[]): readonly UnjudgedResult[] {
  return UNJUDGED.filter((result) => all.some((counts) => countOf(counts, result) > 0));
}

/** 표에서 유찰·결과 모름·명단 나오기 전을 한데 적는 이름이다. 갈래마다의 건수는 막대와 칩이 말한다. */
export const OTHERS = '그 외';

export function othersCount(counts: ResultCounts): number {
  return UNJUDGED.reduce((sum, result) => sum + countOf(counts, result), 0);
}

/** `‘그 외’에는 유찰, 결과 모름 공고가 들어가요`. 그런 공고가 한 건도 없으면 null이고, 표에도 `그 외`를 세우지 않는다. */
export function othersNote(all: readonly ResultCounts[]): string | null {
  const names = unjudgedIn(all).map((result) => RESULT_NAME[result]);
  return names.length === 0 ? null : `‘${OTHERS}’에는 ${names.join(', ')} 공고가 들어가요`;
}
