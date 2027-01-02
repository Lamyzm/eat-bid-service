/**
 * @module 책임: 업체 한 곳의 12달 합계와 운영자가 적은 기준에서 업체 목록의 어느 묶음에 드는지, 처음에 왜 빼 두는지, 주로 무엇을 파는지를 가른다(ADR 0157).
 *
 * 합계와 기준은 소수 글자라 정수로 옮겨 곱한다. 부동소수를 거치면 기준에 꼭 맞는 업체가 실행마다 다른 묶음에 들 수 있다.
 */
import type { AuctionItemAtom } from "@eatbid/contracts";
import { canonicalDecimal, Temporal, type CanonicalDecimal, type Ratio } from "@eatbid/domain";

import { scaled } from "../../../../procurement/domain/bid-position-rule";
import type { KstDate } from "../../../../procurement/domain/kst-day";
import { AVERAGE_SCALE, type FirmPeriodTotals } from "../../../../procurement/shared/firm-period/domain/firm-period-totals";

const RATIO_SCALE = 6;
const AVERAGE_UNIT = 10n ** BigInt(AVERAGE_SCALE);
const RATIO_UNIT = 10n ** BigInt(RATIO_SCALE);

/** 품목을 아는 공고가 이보다 적으면 무엇을 파는 업체인지 말하지 않는다. */
const MINIMUM_ITEM_BID_COUNT = 20;
/** 둘째 품목은 첫 품목의 이 몫(퍼센트) 이상일 때만 함께 적는다. */
const SECOND_ITEM_PERCENT = 30;

export interface FirmListRule {
  readonly minimumBidCount: number;
  /** 소수 첫째 자리까지다. */
  readonly minimumAverageAwardCount: CanonicalDecimal;
  readonly awardShareBelow: Ratio;
  readonly activeWithinDays: number;
  /** 소수 넷째 자리까지다. */
  readonly highBidFloorMultiplier: CanonicalDecimal;
  readonly singleSeatShare: Ratio;
  readonly excludedAreaCodeValueIds: readonly bigint[];
  /** 정하지 않았으면 null이고 이 조건으로는 빼지 않는다. */
  readonly recommendableShareBelow: Ratio | null;
}

export type FirmItems =
  | { readonly kind: "known"; readonly items: readonly AuctionItemAtom[] }
  | { readonly kind: "several" }
  | { readonly kind: "unknown" };

export interface FirmStanding {
  readonly bidsMany: boolean;
  readonly awardedFew: boolean | null;
  readonly awardedPercentOfAverage: number | null;
}

export type FirmSetAsideReason = "customer" | "declined" | "inactive" | "few-recommendable" | "excluded-area" | "occupied-seat";

export interface FirmPlacement {
  /** 기준을 적지 않았으면 null이다. */
  readonly standing: FirmStanding | null;
  /** 처음에 목록에서 빼 두는 까닭 모두다. */
  readonly setAside: readonly FirmSetAsideReason[];
}

/** 업체 하나를 가를 때 그 업체의 합계 말고 더 필요한 것이다. */
export interface PlacementContext {
  readonly rule: FirmListRule | null;
  readonly periodThroughKst: KstDate;
  readonly customerSupplierPartyIds: ReadonlySet<bigint>;
  readonly declinedSupplierPartyIds: ReadonlySet<bigint>;
  /** 지금 계정이 든 자리다. `seatKey`로 만든다. */
  readonly occupiedSeats: ReadonlySet<string>;
}

export const seatKey = (areaCodeValueId: bigint, item: AuctionItemAtom): string => `${areaCodeValueId}:${item}`;

const average = (value: CanonicalDecimal): bigint => scaled(value, AVERAGE_SCALE);

/** 화면에 적는 평균이다. 원래 합에서 소수 첫째 자리로 한 번만 반올림한다. */
export function averageAwardCountText(value: CanonicalDecimal): CanonicalDecimal {
  const tenth = AVERAGE_UNIT / 10n;
  const tenths = (average(value) + tenth / 2n) / tenth;
  return canonicalDecimal(`${tenths / 10n}.${tenths % 10n}`, 1);
}

/** 무엇을 파는 업체인지다. 품목이 하나인 공고가 충분하면 여러 품목을 함께 사는 공고가 더 많아도 그 품목을 적는다. 아니면 여러 품목 공고가 충분한지를 본다. */
export function firmItems(firm: Pick<FirmPeriodTotals, "topItems" | "singleItemBidCount" | "severalItemBidCount">): FirmItems {
  const [first, second] = firm.topItems;
  if (first !== undefined && firm.singleItemBidCount >= MINIMUM_ITEM_BID_COUNT) {
    const both = second !== undefined && second.bidCount * 100 >= first.bidCount * SECOND_ITEM_PERCENT;
    return { kind: "known", items: both ? [first.item, second.item] : [first.item] };
  }
  return { kind: firm.severalItemBidCount >= MINIMUM_ITEM_BID_COUNT ? "several" : "unknown" };
}

/** 낙찰이 평균의 기준 몫보다 적은가다. 평균이 작으면 한두 건 차이로 비율이 크게 흔들려 견주지 않는다. */
function awardsFewerThanShare(awardedCount: number, averageSum: bigint, rule: FirmListRule): boolean {
  return averageSum >= scaled(rule.minimumAverageAwardCount, AVERAGE_SCALE)
    && BigInt(awardedCount) * AVERAGE_UNIT * RATIO_UNIT < scaled(rule.awardShareBelow, RATIO_SCALE) * averageSum;
}

/**
 * 너무 높게 넣은 투찰은 참여 업체 평균과 견주기 어려워 묶음을 나눌 때는 뺀다. 빼면 적은 편이 아닌데 그대로 세면 적어 보이는 업체는 평균과 견준
 * 퍼센트를 내지 않는다. 화면에 적는 낙찰과 평균은 그대로라 그 퍼센트만 보면 성적이 나쁜 업체로 읽힌다. 요즘 넣지 않는 업체는 묶음에는 들지 않지만
 * 퍼센트는 같은 규칙으로 낸다.
 */
function standingOf(firm: FirmPeriodTotals, rule: FirmListRule, active: boolean): FirmStanding {
  const bidsMany = active && firm.bidCount >= rule.minimumBidCount;
  if (firm.highBids === null) return { bidsMany, awardedFew: null, awardedPercentOfAverage: null };
  const all = average(firm.averageAwardCount);
  const few = awardsFewerThanShare(firm.awardedCount - firm.highBids.awardedCount, all - average(firm.highBids.averageAwardCount), rule);
  const onlyLooksFew = !few && awardsFewerThanShare(firm.awardedCount, all, rule);
  return { bidsMany, awardedFew: active && few, awardedPercentOfAverage: onlyLooksFew ? null : percentOf(firm.awardedCount, all) };
}

function percentOf(awardedCount: number, averageSum: bigint): number {
  return Number((BigInt(awardedCount) * AVERAGE_UNIT * 100n + averageSum / 2n) / averageSum);
}

/**
 * 넣은 공고 대부분이 한 지역이고, 품목을 아는 공고 대부분이 한 품목일 때만 그 자리를 낸다. 자리 하나에 매인 업체가 아니면 null이다. 여러 품목을 함께
 * 사는 공고도 분모에 넣는다. 빼면 그런 공고에 주로 넣는 업체가 한 품목 업체로 읽혀 목록에서 빠진다.
 */
function onlySeat(firm: FirmPeriodTotals, share: Ratio): string | null {
  const items = firmItems(firm);
  const [first] = firm.topItems;
  if (firm.mainArea === null || first === undefined || items.kind !== "known" || items.items.length !== 1) return null;
  const reaches = (part: number, whole: number) => BigInt(part) * RATIO_UNIT >= scaled(share, RATIO_SCALE) * BigInt(whole);
  return reaches(firm.mainArea.bidCount, firm.bidCount) && reaches(first.bidCount, firm.singleItemBidCount + firm.severalItemBidCount)
    ? seatKey(firm.mainArea.codeValueId, first.item)
    : null;
}

/**
 * eatbid 추천을 받을 수 있는 공고의 몫이 기준보다 적은가다. 하한율을 모르는 공고는 어느 쪽인지 말할 수 없어 분모에서 뺀다. 세기 전의 build는 적은지
 * 모르므로 빼지 않는다.
 */
function fewRecommendable({ bidCount, recommendableBids }: FirmPeriodTotals, shareBelow: Ratio | null): boolean {
  if (recommendableBids === null || shareBelow === null) return false;
  return BigInt(recommendableBids.bidCount) * RATIO_UNIT
    < scaled(shareBelow, RATIO_SCALE) * BigInt(bidCount - recommendableBids.unknownFloorBidCount);
}

/**
 * 업체를 하나씩 가르는 함수를 만든다. 업체가 수천 곳이라 기준 날짜는 여기서 한 번만 셈한다. 기준을 적지 않았으면 우리 고객과 전화하지 않을 업체만 가른다.
 */
export function firmPlacer(context: PlacementContext): (firm: FirmPeriodTotals) => FirmPlacement {
  const { rule } = context;
  const known = (firm: FirmPeriodTotals): FirmSetAsideReason[] => [
    ...context.customerSupplierPartyIds.has(firm.supplierPartyId) ? ["customer" as const] : [],
    ...context.declinedSupplierPartyIds.has(firm.supplierPartyId) ? ["declined" as const] : [],
  ];
  if (rule === null) return (firm) => ({ standing: null, setAside: known(firm) });
  const activeSince = Temporal.PlainDate.from(context.periodThroughKst).subtract({ days: rule.activeWithinDays }).toString();
  const excluded = new Set(rule.excludedAreaCodeValueIds);
  return (firm) => {
    const active = firm.lastOpenedOn >= activeSince;
    const seat = onlySeat(firm, rule.singleSeatShare);
    return {
      standing: standingOf(firm, rule, active),
      setAside: [
        ...known(firm),
        ...active ? [] : ["inactive" as const],
        ...fewRecommendable(firm, rule.recommendableShareBelow) ? ["few-recommendable" as const] : [],
        // 여러 시군에 함께 열린 공고가 많아 넣은 지역 전부로 가르면 다른 시군의 업체까지 빠진다. 가장 많이 넣은 지역 하나만 본다.
        ...firm.mainArea !== null && excluded.has(firm.mainArea.codeValueId) ? ["excluded-area" as const] : [],
        ...seat !== null && context.occupiedSeats.has(seat) ? ["occupied-seat" as const] : [],
      ],
    };
  };
}
