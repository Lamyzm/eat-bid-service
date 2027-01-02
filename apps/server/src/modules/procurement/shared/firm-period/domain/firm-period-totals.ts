/** @module 책임: 업체 한 곳이 지난달까지 12달에 넣은 공고의 합계를 담는 값의 모양을 소유한다(ADR 0157). */
import type { AuctionItemAtom } from "@eatbid/contracts";
import type { CanonicalDecimal, Money } from "@eatbid/domain";

import type { KstDate } from "../../../domain/kst-day";

/** `mart.firm_period_summary`가 평균을 남기는 소수 자릿수다. */
export const AVERAGE_SCALE = 12;

/** 업체 한 곳이 기간에 넣은 공고의 합계다. 평균은 반올림하지 않은 합이다. */
export interface FirmPeriodTotals {
  readonly supplierPartyId: bigint;
  readonly supplierLabel: string | null;
  readonly bidCount: number;
  readonly awardedCount: number;
  readonly averageAwardCount: CanonicalDecimal;
  readonly nextRankCount: number;
  readonly belowFloorCount: number;
  readonly awardedAmount: Money | null;
  readonly lastOpenedOn: KstDate;
  /** 기준을 적기 전에 센 build면 null이다. 0건과 다르다. */
  readonly highBids: { readonly bidCount: number; readonly awardedCount: number; readonly averageAwardCount: CanonicalDecimal } | null;
  /** eatbid 추천을 받을 수 있는 공고와, 하한율을 몰라 받을 수 있는지 모르는 공고에 넣은 수다. 세기 전의 build면 null이다. 0건과 다르다. */
  readonly recommendableBids: { readonly bidCount: number; readonly unknownFloorBidCount: number } | null;
  /** 가장 많이 넣은 자리 지역이다. 여러 시군에 함께 열린 공고는 열린 지역마다 센다. 자리 지역에 넣은 적이 없으면 null이다. */
  readonly mainArea: { readonly codeValueId: bigint; readonly bidCount: number } | null;
  readonly singleItemBidCount: number;
  readonly severalItemBidCount: number;
  /** 품목이 하나인 공고에서 많이 나온 순으로 둘까지다. */
  readonly topItems: readonly { readonly item: AuctionItemAtom; readonly bidCount: number }[];
}
