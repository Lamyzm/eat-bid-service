/**
 * @module 책임: 결과 `내 공고` 목록의 공고를 묶는다 — 개찰일로(최근 날 먼저, 머리는 날·공고 수·결과 갈래 수) 또는 결과로(결과 차례, 하한
 * 위는 낙찰과 차이가 작은 순·하한미달은 하한에 가까운 순)(시안 R3 `byDay`·`byRes`).
 */
import type { MyAuctionLedgerResult } from '@eatbid/contracts/api/v1/me';

import { formatCount } from '@/shared/lib/number-format';

import { dayTitle } from '@/app/(workspace)/results/_utils/present-kst';

import { RESULT_ORDER, type AuctionView } from './present-auction';

export interface LedgerGroupView {
  readonly key: string;
  /** `오늘 11-24 (화)` 또는 `하한 위`. */
  readonly title: string;
  /** `3건` */
  readonly count: string;
  /** 개찰일 묶음은 `낙찰 1 · 하한 위 1 · 명단 대기 1`, 결과 묶음은 줄 차례의 뜻(`낙찰과 차이가 작은 순`). */
  readonly note: string;
  readonly auctions: readonly AuctionView[];
}

export function groupByDay(
  auctions: readonly AuctionView[],
  today: string
): readonly LedgerGroupView[] {
  const byDay = new Map<string, AuctionView[]>();
  for (const auction of auctions)
    byDay.set(auction.day, [...(byDay.get(auction.day) ?? []), auction]);
  return [...byDay].map(([day, list]) => ({
    key: day,
    title: dayTitle(day, today),
    count: formatCount(list.length),
    // 공고 하나는 한 갈래로만 센다 — 갈래 수의 합이 머리의 공고 수와 같다(#925 소리 내 읽기 리뷰).
    note: RESULT_ORDER.flatMap(([result, label]) => {
      const count = list.filter((auction) => auction.result === result).length;
      return count === 0 ? [] : [`${label} ${count}`];
    }).join(' · '),
    auctions: list
  }));
}

/** 그 묶음과 같은 결과인 사업장의 차이 중 가장 작은 것(%p 절댓값)이다. 차이를 모르면 맨 뒤로 간다. */
function nearest(auction: AuctionView, result: MyAuctionLedgerResult): number {
  const gaps = auction.businesses.flatMap((line) =>
    line.result === result && line.gap !== null
      ? [Math.abs(Number.parseFloat(line.gap.text.replace('−', '-')))]
      : []
  );
  return gaps.length === 0 ? Number.POSITIVE_INFINITY : Math.min(...gaps);
}

const HINT: Partial<Record<MyAuctionLedgerResult, string>> = {
  'above-floor': '낙찰과 차이가 작은 순',
  'below-floor': '하한에 가까운 순'
};

export function groupByResult(auctions: readonly AuctionView[]): readonly LedgerGroupView[] {
  return RESULT_ORDER.flatMap(([result, label]) => {
    const list = auctions.filter((auction) => auction.result === result);
    if (list.length === 0) return [];
    // 차이는 화면 차례만 정하는 값이라 소수 셋째 자리 글을 Number로 견줘도 판정이 바뀌지 않는다.
    const ordered =
      result === 'above-floor' || result === 'below-floor'
        ? list.toSorted((left, right) => nearest(left, result) - nearest(right, result))
        : list;
    return [
      {
        key: result,
        title: label,
        count: formatCount(list.length),
        note: HINT[result] ?? '',
        auctions: ordered
      }
    ];
  });
}
