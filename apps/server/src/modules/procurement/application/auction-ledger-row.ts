/**
 * @module 책임: 공고 장부 한 줄(공고 × 사업장)의 판정 규칙 — 하한·낙찰(관측된 낙찰 결정, 없으면 하한 위 최저와 단독입찰 규칙)·내 값·eatbid 값과 그 이용권 판정·이용권 전
 * 값, 그리고 기초금액 대비 %와 원 금액을 만드는 한 식 — 을 소유한다.
 *
 * 화면마다 따로 세던 숫자가 7곳에서 어긋났다(#307). 그래서 승패와 하한 위아래는 모두 투찰률(예정가격 대비 %) 정수 산술로 정한다. 보이는 소수로
 * 비교하면 반올림 하나가 하한 위·아래를 뒤집는다. 화면에 보일 투찰 값은 명단에 적힌 금액과 그 금액 ÷ 기초금액이다(#1604). 명단에 금액이 없는
 * 투찰과 하한·eatbid 값만 기초금액 대비 %(소수 넷째, 반올림)에서 `올림(기초금액 × % / 100)`으로 금액을 만든다.
 */
import {
  baseRelativeBidRate,
  canonicalDecimal,
  krw,
  Temporal,
  type BaseRelativeBidRate,
  type BidRate,
  type Money,
} from "@eatbid/domain";

import { positionBaseRelativeRate } from "../domain/bid-position-rule";
import { KST_TIME_ZONE, kstMonthFirstDayText, kstMonthOf, kstMonthSpan, shiftKstMonth, type KstMonth } from "../domain/kst-month";
import { LEARNED_PICK_FLOOR_RATE, learnedPickVersion } from "../domain/learned-pick-table";
import { multipleText } from "../domain/market-position-pick";
import { plannedComparableToBase } from "../domain/planned-base-comparable";
import type { LedgerReplay } from "./auction-ledger-replay";
import type { AccountPassPeriod, AuctionLedgerFactRecord } from "./auction-ledger-reader";
import type { CodeReferenceRecord } from "./auction-reader";
import type { LearnedPickLookup, LearnedPickModelRecord } from "./learned-pick-reader";

/**
 * 장부 규칙의 판이다. 낙찰 정의·값 환산·이용권 판정 가운데 하나라도 바꾸면 올린다 — 같은 판이면 같은 사실에서 같은 줄이 나와야
 * 지표를 되짚을 수 있다(AGENTS 7).
 */
export const AUCTION_LEDGER_CALCULATION_VERSION = "auction-ledger-6";

export interface LedgerValue {
  readonly rate: BaseRelativeBidRate;
  readonly amount: Money;
}

export type LedgerOutcome =
  | { readonly state: "awarded"; readonly winning: LedgerValue | null }
  | { readonly state: "failed" }
  | { readonly state: "undetermined" };

export interface LedgerOwnBid {
  readonly value: LedgerValue | null;
  readonly belowFloor: boolean | null;
  readonly won: boolean;
}

/** 낙찰 업체다. 업체 id가 묶는 열쇠이고, 이름은 표시용 관측 라벨이라 없을 수 있다(AGENTS 2). */
export interface LedgerWinner {
  readonly supplierPartyId: bigint;
  readonly label: string | null;
}

export type LedgerNoValueReason = "outside-pass" | "not-computed";

export type LedgerEatbid =
  | { readonly state: "value"; readonly value: LedgerValue; readonly modelVersion: string }
  | { readonly state: "none"; readonly reason: LedgerNoValueReason };

/**
 * 이용권 전 값이다. 이용권 밖 달의 공고에 그 개찰 달 모형이 미리 낸 값이 있을 때만 있다. 실제로 받은 값이 아니라 `eatbid`는 그대로
 * `outside-pass`이고 성적 합계에 들지 않는다(#394). 근거로 모형 판과 학습 기간을 함께 둔다.
 */
export interface LedgerBeforePass {
  readonly value: LedgerValue;
  readonly modelVersion: string;
  readonly trainingFromMonth: KstMonth;
  readonly trainingThroughMonth: KstMonth;
}

export interface AuctionLedgerRowRecord {
  readonly auctionAttemptId: bigint;
  readonly registeredBusinessId: bigint;
  readonly openedAt: Temporal.Instant;
  readonly openedMonth: KstMonth;
  readonly organizationId: bigint;
  readonly organizationLabel: string | null;
  readonly displayBidNo: string | null;
  readonly title: string | null;
  /** 공고가 적은 품목 라벨이다. 사실을 읽은 길이 품목을 함께 읽었을 때만 있고, 응답에는 `include=item`을 물었을 때만 싣는다. */
  readonly itemLabel?: string | null;
  readonly baseAmount: Money;
  readonly floorRate: BidRate | null;
  readonly floor: LedgerValue | null;
  readonly bidderCount: number;
  readonly outcome: LedgerOutcome;
  readonly own: LedgerOwnBid | null;
  readonly eatbid: LedgerEatbid;
  /** 낙찰 업체를 물었을 때만 있다. 낙찰이 아니거나 누가 땄는지 가릴 수 없으면 null이다. */
  readonly winner?: LedgerWinner | null;
  /** 이용권 전 값을 물었을 때만 있다. 이용권 안이거나 미리 낸 값이 없으면 null이다. */
  readonly beforePass?: LedgerBeforePass | null;
  /** 월별 보고 칸(`include=report`)을 물었을 때만 있다. 회차 요약에 낙찰방식이 관측되지 않았으면 null이다. */
  readonly awardMethod?: CodeReferenceRecord | null;
  /** 다시 계산한 값(`include=replay`, PDR-0034)을 물었을 때만 있다. 이용권과 상관없는 지난 공고의 값이다. */
  readonly replay?: LedgerReplay;
}

/** 금액 둘의 순서다. 부동소수로 견주지 않는다(AGENTS 15). */
export function compareAmounts(left: Money, right: Money): number {
  return compareScaled(left.amount, right.amount, 2);
}

/** 기초금액 대비 % 둘의 순서다. 소수 넷째 자리까지 정수로 맞춰 견준다. */
export function compareBaseRelativeRates(left: BaseRelativeBidRate, right: BaseRelativeBidRate): number {
  return compareScaled(left, right, 4);
}

function compareScaled(left: string, right: string, scale: number): number {
  const difference = scaled(left, scale) - scaled(right, scale);
  return difference < 0n ? -1 : difference > 0n ? 1 : 0;
}

/** 소수점을 떼어 정수 계수로 만든다. 자리수가 scale보다 길면 던진다 — 조용히 자르면 비교가 틀린다. */
function scaled(text: string, scale: number): bigint {
  const [whole, fraction = ""] = text.split(".");
  if (fraction.length > scale) throw new RangeError(`소수 자리가 ${scale}을 넘는다: ${text}`);
  return BigInt(`${whole}${fraction.padEnd(scale, "0")}`);
}

function decimalText(coefficient: bigint, scale: number): string {
  const digits = coefficient.toString().padStart(scale + 1, "0");
  return `${digits.slice(0, -scale)}.${digits.slice(-scale)}`;
}

/** 원 금액 = 올림(기초금액 × % / 100). 기초금액 소수 둘째 × % 소수 넷째라 분모는 10^8이다. */
export function ledgerAmount(baseAmount: Money, rate: BaseRelativeBidRate): Money {
  const numerator = scaled(baseAmount.amount, 2) * scaled(rate, 4);
  const denominator = 10n ** 8n;
  const won = (numerator + denominator - 1n) / denominator;
  return krw(canonicalDecimal(`${won}.00`, 2));
}

/** 사정률 10,000%를 소수 셋째 자리 정수로 적은 것이다. 회차 요약 mart가 투찰률 축 낙찰률을 비우는 경계와 같다. */
const RATE_LIMIT = 10_000n * 1_000n;

/** 기초금액 대비 100,000%를 소수 넷째 자리 정수로 적은 것이다. 공개 계약의 `baseRelativeBidRate`가 담는 끝이다. */
const BASE_RELATIVE_LIMIT = 100_000n * 10_000n;

/**
 * 투찰률(예정가격 대비 %, 소수 셋째)을 기초금액 대비 %(소수 넷째)로 옮긴다: 투찰률 × 예정가격 ÷ 기초금액, 반올림. 하한율도 같은 길로
 * 이 공고 하한이 된다. 기초금액이 0이거나 예정가격이 기초금액과 같은 축의 금액이 아니면(단가 계약 공고처럼 예정가격이 단가로 적힌
 * 공고, #905) 옮길 수 없다 — 0.0x% 하한을 내느니 값 없음으로 둔다. 원천에 드물게 있는 음수나 10,000 이상의 사정률도 값 없음이다(domain-and-data.md). 그대로 옮기면 그
 * 회차 하나 때문에 응답 전체가 실패한다.
 */
export function baseRelativeOf(rate: string, plannedAmount: Money, baseAmount: Money): BaseRelativeBidRate | null {
  if (!plannedComparableToBase(plannedAmount.amount, baseAmount.amount)) return null;
  const observed = scaled(rate, 3);
  if (observed < 0n || observed >= RATE_LIMIT) return null;
  const base = scaled(baseAmount.amount, 2);
  // 소수 셋째 × 10 = 소수 넷째. 반올림은 2배 더해 나누는 정수 산술이다.
  const numerator = observed * scaled(plannedAmount.amount, 2) * 10n;
  const coefficient = (numerator * 2n + base) / (base * 2n);
  return baseRelativeBidRate(canonicalDecimal(decimalText(coefficient, 4), 4));
}

/**
 * 관측한 투찰 금액을 기초금액 대비 %(소수 넷째, 반올림)와 함께 값으로 만든다: 금액 ÷ 기초금액 × 100. 금액은 관측 그대로다 — %에서 금액을
 * 다시 셈하면 올림 때문에 사장님이 넣은 금액과 1원이 달라진다. 기초금액이 0이면 %를 셀 수 없어 null이다.
 * 공개 계약이 담는 정수부 다섯 자리를 넘는 %도 null이다. 그런 줄 하나 때문에 응답 전체가 실패하지 않게 한다.
 */
export function submittedValueOf(amount: Money, baseAmount: Money): LedgerValue | null {
  const base = scaled(baseAmount.amount, 2);
  if (base === 0n) return null;
  // 금액과 기초금액이 같은 소수 둘째 계수라 나누면 비율이다. × 100(%) × 10^4(소수 넷째)를 분자에 둔다.
  const numerator = scaled(amount.amount, 2) * 100n * 10_000n;
  const coefficient = (numerator * 2n + base) / (base * 2n);
  if (coefficient >= BASE_RELATIVE_LIMIT) return null;
  return { rate: baseRelativeBidRate(canonicalDecimal(decimalText(coefficient, 4), 4)), amount };
}

/** 이 공고 하한 값(하한율을 기초금액 대비 %·원으로 옮긴 값)이다. 장부 줄의 `floor`와 같은 셈이다. 옮길 수 없으면 null이다. */
export function ledgerFloorOf(fact: Pick<AuctionLedgerFactRecord, "floorRate" | "baseAmount" | "plannedAmount">): LedgerValue | null {
  return valueOf(fact.floorRate, fact);
}

/**
 * 넣은 금액이 이 공고의 하한 금액보다 낮은가다. 하한 금액은 하한율 × 예정가격을 원 아래 둘째 자리까지 내린 값이고 mart `day_floor_amount`와 같은 셈이다.
 * 기초금액 대비 %(`ledgerFloorOf`)끼리 견주면 반올림 때문에 하한에 딱 붙은 값의 판정이 뒤집힌다. 금액을 모르거나 하한을 화면에 내지 못하는
 * 공고에서는 무엇에 못 미쳤는지 말할 수 없어 null이다.
 */
export function belowFloorAmount(
  amount: Money | null,
  fact: Pick<AuctionLedgerFactRecord, "floorRate" | "baseAmount" | "plannedAmount">,
): boolean | null {
  if (amount === null || fact.floorRate === null || fact.plannedAmount === null || ledgerFloorOf(fact) === null) return null;
  // 하한율 % 소수 셋째 × 예정가격 소수 둘째는 10^5, % 단위까지 10^7이 분모다. 소수 둘째 계수로 내리려면 10^5으로 나눈다.
  const floor = scaled(fact.floorRate, 3) * scaled(fact.plannedAmount.amount, 2) / 10n ** 5n;
  return scaled(amount.amount, 2) < floor;
}

/**
 * 투찰률이 이 공고의 하한율보다 낮은가다. 명단 SQL이 하한 이상을 고르는 조건(`bid_rate >= floor_rate`)과 같은 셈이다. eaT는 투찰률을 소수 셋째 자리에서
 * 버리므로 하한 금액에 1원만 모자라도 하한율보다 낮게 적힌다. 기초금액 대비 %끼리 견주면 소수 넷째 자리에서 같아져 하한 이상으로 뒤집힌다(#1604).
 */
export function belowFloorRate(rate: string | null, floorRate: string | null): boolean | null {
  return rate === null || floorRate === null ? null : compareScaled(rate, floorRate, 3) < 0;
}

/** 값 환산이 읽는 금액 칸이다. 회차 사실만 가진 조회(업체 칸 없음)도 같은 식을 쓰도록 업체 칸을 요구하지 않는다. */
type LedgerAmounts = Pick<AuctionLedgerFactRecord, "baseAmount" | "plannedAmount">;

function valueOf(rate: string | null, fact: LedgerAmounts): LedgerValue | null {
  if (rate === null || fact.plannedAmount === null) return null;
  const relative = baseRelativeOf(rate, fact.plannedAmount, fact.baseAmount);
  return relative === null ? null : { rate: relative, amount: ledgerAmount(fact.baseAmount, relative) };
}

/**
 * 명단 투찰 하나의 값이다. 명단에 금액이 있으면 그 금액 그대로이고, 없을 때만 투찰률에서 환산한다. 투찰률은 소수 셋째 자리에서 버린 값이라 환산한 금액은
 * 실제 투찰보다 몇 원에서 백여 원 낮고, 같은 투찰이 개찰 앞뒤로 다른 %가 된다(#1604). 단가로 적힌 공고처럼 %로 옮길 수 없는 공고는 금액이 있어도 null이다
 * — 기초금액으로 나눈 값에 뜻이 없다(#905).
 */
export function rosterValueOf(amount: Money | null, rate: string | null, fact: LedgerAmounts): LedgerValue | null {
  const converted = valueOf(rate, fact);
  return converted === null || amount === null ? converted : submittedValueOf(amount, fact.baseAmount);
}

/** 투찰률 둘이 같은 값인가. 소수 셋째 자리까지 정수로 맞춰 견준다 — 문자열 꼴(`90.5`·`90.500`)이 달라도 같은 값이다. */
export function sameRate(left: string, right: string): boolean {
  return scaled(left, 3) === scaled(right, 3);
}

/**
 * 결과는 관측을 먼저, 계산을 나중에 읽는다(AGENTS 3).
 *
 * 1. eaT가 낸 낙찰 결정이 이 revision에 관측돼 있으면 그것이 결과다. 결과 기간 집계 reader(#1174)와 학교의 처음 회차부터 읽는 reader(#1612)는
 *    이 순서에 기대어 결정이 있는 회차의 명단을 훑지 않는다 — 이 단계 앞에 명단 칸을 읽는 판정을 넣으면 그 reader들도 함께 고친다. 하한 위 최저는 최저가(003) 공고의 근사일 뿐이고, 적격심사
 *    공고·1순위 포기로 승계된 공고는 명단 열로 낙찰자를 설명하지 못한다(최저가 공고에서도 하한 위 최저가 지고 다른 업체가 낙찰된
 *    회차가 관측됐다, EAT-200). 관측된 결정을 계산으로 덮으면 우리 해석이 원천 사실을 이긴다.
 * 2. 결정이 관측되지 않았으면 계산한다. 하한율을 모르거나 명단을 관측하지 못했으면 하한 위가 무엇인지 모르므로 가리지 않는다.
 *    하한 위 투찰이 없으면 유찰이다.
 * 3. 하한 위가 한 곳뿐이면 단독입찰 처리 방법이 결과를 가른다. 허용안함이면 eaT는 혼자 들어온 공고를 유찰로 닫으므로 그 한 곳을
 *    낙찰로 세면 장부가 없는 낙찰을 만든다. 방법을 관측하지 못했으면(eat-v4 전 해석) 허용함이라 가정하지 않고 판정 불가로 둔다 —
 *    원천은 99.8%가 허용안함이라 "허용함"으로 메우는 쪽이 더 자주 틀린다.
 */
/**
 * 낙찰 판정이 읽는 회차 칸이다. 업체 칸이 없다 — 지도 낙찰 소식의 "안 넣은 공고"처럼 업체 축 없는 회차 사실(#445)도 결과 화면과 같은
 * 판정을 받아야 같은 공고가 두 화면에서 다른 결과로 보이지 않는다(ADR 0106 결정 5).
 */
export type LedgerRoundOutcomeFacts = LedgerAmounts & Pick<
  AuctionLedgerFactRecord,
  "awardDecision" | "floorRate" | "rosterObserved" | "lowestValidRate" | "lowestValidAmount" | "validSupplierCount" | "soloBid"
>;

export function roundOutcomeOf(fact: LedgerRoundOutcomeFacts): LedgerOutcome {
  if (fact.awardDecision !== null) {
    return { state: "awarded", winning: rosterValueOf(fact.awardDecision.awardedAmount, fact.awardDecision.awardedRate, fact) };
  }
  if (fact.floorRate === null || !fact.rosterObserved) return { state: "undetermined" };
  if (fact.lowestValidRate === null) return { state: "failed" };
  if (fact.validSupplierCount === 1) {
    if (fact.soloBid === "not-allowed") return { state: "failed" };
    if (fact.soloBid === null) return { state: "undetermined" };
  }
  return { state: "awarded", winning: rosterValueOf(fact.lowestValidAmount, fact.lowestValidRate, fact) };
}

/**
 * 줄 하나의 결과(회차 결과와 이 업체의 투찰)를 정하는 칸이다. 화면 칸(기관·제목·명단 줄 수)은 들지 않는다 — 결과 기간 집계는 이 칸만 읽어
 * 장부 줄과 같은 판정을 받는다(#1174).
 */
export type LedgerResultFacts = LedgerRoundOutcomeFacts & Pick<
  AuctionLedgerFactRecord,
  "supplierPartyId" | "ownBidCount" | "ownLowestRate" | "ownLowestAmount" | "ownLowestValidRate"
>;

/** 낙찰은 결과 판정과 같은 길로 가린다 — 결과가 낙찰이 아니면 이 업체도 낙찰이 아니다. */
function wonBy(fact: LedgerResultFacts, outcome: LedgerOutcome): boolean {
  if (outcome.state !== "awarded") return false;
  if (fact.awardDecision !== null) return fact.awardDecision.supplierPartyId === fact.supplierPartyId;
  // 한 업체가 여러 줄을 냈으면 가장 낮은 줄이 하한 아래여도 다른 줄이 하한 위 최저일 수 있다. 낙찰은 하한 위 줄로 가린다.
  // 투찰률이 셋째 자리까지 같고 금액만 몇 원 다른 두 업체는 둘 다 낙찰로 읽힌다. 결정이 없는 회차의 승패 규칙은 #1604에서 바꾸지 않았다.
  return fact.ownLowestValidRate !== null && fact.lowestValidRate !== null && sameRate(fact.ownLowestValidRate, fact.lowestValidRate);
}

function ownOf(fact: LedgerResultFacts, outcome: LedgerOutcome): LedgerOwnBid | null {
  if (fact.ownBidCount === 0) return null;
  const rate = fact.ownLowestRate;
  return {
    value: rosterValueOf(fact.ownLowestAmount, rate, fact),
    belowFloor: belowFloorRate(rate, fact.floorRate),
    won: wonBy(fact, outcome),
  };
}

/**
 * 낙찰 업체는 결과와 같은 길로 고른 후보(관측된 결정 우선, 없으면 하한 위 최저 하나)에서 읽고, 결과가 낙찰일 때만 낸다. 유찰·판정
 * 불가 공고에 하한 위 최저 업체를 적으면 장부가 없는 낙찰자를 만든다.
 */
export function roundWinnerOf(
  fact: Pick<AuctionLedgerFactRecord, "winnerParty">,
  outcome: LedgerOutcome,
): LedgerWinner | null | undefined {
  if (fact.winnerParty === undefined) return undefined;
  if (outcome.state !== "awarded" || fact.winnerParty === null) return null;
  return { supplierPartyId: fact.winnerParty.supplierPartyId, label: fact.winnerParty.label };
}

function monthStart(month: KstMonth): Temporal.Instant {
  return Temporal.PlainDate.from(kstMonthFirstDayText(month)).toZonedDateTime(KST_TIME_ZONE).toInstant();
}

/**
 * 장부의 eatbid 칸은 "이 계정이 이 줄의 공고에서 이 사업장에 값을 받았나"다. 계정이 등록한 사업장은 모두 값을 받으므로(#827) 판정은
 * 이용권 하나다. 장부 줄은 이미 이 계정이 등록한 사업장의 것뿐이다.
 * - 이용권은 개찰 KST 달 단위다. 그 달 어느 순간이라도 이용권이 있었으면 그 달 공고는 안이다. 시작 시각으로 공고 하나하나를 자르면
 *   같은 달 성적이 시작 날짜에 따라 반쪽이 되어 달끼리 견줄 수 없다.
 * 옛 업체별 스위치(`app.learned_pick_enablement`)와 값 받는 업체 지정은 보지 않는다. 같은 업체가 다른 계정에 있어도 그 업체의 학습 값은
 * 계정과 무관하게 같은 값이라, 그 값을 이 계정 장부에 싣는 것이 이 계정이 받은 값 그대로다.
 */
export function insidePass(periods: readonly AccountPassPeriod[], openedAt: Temporal.Instant): boolean {
  const month = kstMonthOf(openedAt);
  const monthFrom = monthStart(month);
  const monthBefore = monthStart(shiftKstMonth(month, 1));
  // 그 달과 겹치는 이용권 구간이 비지 않아야 한다. 해지로 비운 줄(시작 = 끝)은 달 안에 있어도 아무 시각도 품지 않는다.
  return periods.some((period) => {
    const from = Temporal.Instant.compare(period.startsAt, monthFrom) > 0 ? period.startsAt : monthFrom;
    const before = Temporal.Instant.compare(period.endsAt, monthBefore) < 0 ? period.endsAt : monthBefore;
    return Temporal.Instant.compare(from, before) < 0;
  });
}

/**
 * 장부 줄 하나가 이 계정에서 어느 몫인가다. `inside-pass`는 eatbid 값을 받은 줄이고, 나머지는 이용권이 있었다면 받았을 줄이라
 * `before-pass`다(#827 — 계정이 등록한 사업장은 모두 받으므로 빼는 줄이 없다).
 */
export type LedgerShare = "inside-pass" | "before-pass";

export function ledgerShareOf(periods: readonly AccountPassPeriod[], openedAt: Temporal.Instant): LedgerShare {
  return insidePass(periods, openedAt) ? "inside-pass" : "before-pass";
}

/**
 * eatbid 칸은 그 공고 마감 전에 이 계정에 실제로 나갈 수 있던 학습 맞춤 값만이다(ADR 0076). 이용권 판정이 먼저다: 이용권 밖 공고는 값이
 * 있어도 내지 않는다. 이 칸은 "그때 받은 값"의 기록이고, 성적·결과·학교 화면의 `eatbid 값이었다면`은 이 칸이 아니라 지금 방식으로 다시
 * 계산한 값(`replay`, PDR-0034)으로 센다 — 끝난 공고는 활성 값 build에 없어 이 칸이 거의 늘 비기 때문이다.
 */
export function eatbidOf(
  fact: AuctionLedgerFactRecord,
  passed: boolean,
  lookup: LearnedPickLookup | undefined,
): LedgerEatbid {
  if (!passed) return { state: "none", reason: "outside-pass" };
  const learned = learnedValueOf(fact, lookup);
  return learned === null
    ? { state: "none", reason: "not-computed" }
    : { state: "value", value: learned.value, modelVersion: learned.modelVersion };
}

export type LearnedValue = { readonly value: LedgerValue; readonly modelVersion: string; readonly model: LearnedPickModelRecord };

export function learnedValueOf(fact: AuctionLedgerFactRecord, lookup: LearnedPickLookup | undefined): LearnedValue | null {
  if (fact.floorRate !== LEARNED_PICK_FLOOR_RATE || lookup?.kind !== "value") return null;
  const rate = positionBaseRelativeRate(fact.floorRate, multipleText(lookup.multipleTenThousandths));
  return {
    value: { rate, amount: ledgerAmount(fact.baseAmount, rate) },
    modelVersion: learnedPickVersion(lookup.model.sha256),
    model: lookup.model,
  };
}

/**
 * 이용권 밖 공고의 이용권 전 값이다(#394). eatbid 값과 같은 길(하한율 90, 활성 값 build의 값 줄, 공고 입력이 그대로)로 고르고, 모형의
 * 학습 끝 달이 개찰 달보다 앞설 때만 낸다 — 그래야 "그 달이 오기 전에 미리 계산해 둔 값"이다. 학습 기간이 개찰 달에 닿은 모형의 값은
 * 결과를 본 뒤의 값이라 내지 않는다. 이용권 안 공고는 이미 `eatbid`가 값을 내므로 null이다(`LedgerShare`).
 */
export function beforePassOf(
  fact: AuctionLedgerFactRecord,
  share: LedgerShare,
  lookup: LearnedPickLookup | undefined,
): LedgerBeforePass | null {
  if (share !== "before-pass") return null;
  const learned = learnedValueOf(fact, lookup);
  if (learned === null) return null;
  const openedMonth = kstMonthOf(fact.openedAt);
  // 양끝을 포함한 달 수가 2 이상이어야 학습 끝 달이 개찰 달보다 앞선다.
  if (kstMonthSpan(learned.model.trainingThroughMonth, openedMonth) < 2) return null;
  return {
    value: learned.value,
    modelVersion: learned.modelVersion,
    trainingFromMonth: learned.model.trainingFromMonth,
    trainingThroughMonth: learned.model.trainingThroughMonth,
  };
}

/** 사업장·값 칸을 뺀 줄 사실이다. 운영자 업체 장부(#403)도 이 한 길로 하한·결과·넣은 값을 만든다. */
export type LedgerRowFacts = Omit<AuctionLedgerRowRecord, "registeredBusinessId" | "eatbid" | "winner" | "beforePass" | "replay">;

export function ledgerRowFacts(fact: AuctionLedgerFactRecord): LedgerRowFacts {
  const { outcome, own } = ledgerResultOf(fact);
  return { ...roundRowFacts(fact, outcome), own };
}

/** 줄 하나의 회차 결과와 이 업체의 투찰이다. 장부 줄(`ledgerRowFacts`)과 결과 기간 집계가 이 한 길로 판정한다. */
export function ledgerResultOf(fact: LedgerResultFacts): Pick<LedgerRowFacts, "outcome" | "own"> {
  const outcome = roundOutcomeOf(fact);
  return { outcome, own: ownOf(fact, outcome) };
}

/**
 * 업체 투찰 칸이 없는 줄 사실이다. 결과 화면의 `명단 대기` 줄처럼 확장이 관측한 투찰만 있고 명단에 그 업체 줄이 없으면 넣은 값을 명단에서
 * 읽을 수 없다 — 업체 id를 지어내 `ledgerRowFacts`에 넘기지 않고 넣은 값을 null로 둔다(#445와 같은 까닭).
 */
export function ledgerRoundRowFacts(fact: Omit<AuctionLedgerFactRecord, "supplierPartyId">): LedgerRowFacts {
  return { ...roundRowFacts(fact, roundOutcomeOf(fact)), own: null };
}

function roundRowFacts(fact: Omit<AuctionLedgerFactRecord, "supplierPartyId">, outcome: LedgerOutcome): Omit<LedgerRowFacts, "own"> {
  const floorRate = fact.floorRate;
  return {
    auctionAttemptId: fact.auctionAttemptId,
    openedAt: fact.openedAt,
    openedMonth: kstMonthOf(fact.openedAt),
    organizationId: fact.organizationId,
    organizationLabel: fact.organizationLabel,
    displayBidNo: fact.displayBidNo,
    title: fact.title,
    ...(fact.itemLabel === undefined ? {} : { itemLabel: fact.itemLabel }),
    baseAmount: fact.baseAmount,
    floorRate,
    floor: valueOf(floorRate, fact),
    bidderCount: fact.bidderCount,
    outcome,
  };
}

export function ledgerRow(
  fact: AuctionLedgerFactRecord,
  registeredBusinessId: bigint,
  eatbid: LedgerEatbid,
  beforePass?: LedgerBeforePass | null,
): AuctionLedgerRowRecord {
  const facts = ledgerRowFacts(fact);
  const winner = roundWinnerOf(fact, facts.outcome);
  return {
    ...facts,
    registeredBusinessId,
    eatbid,
    ...(winner === undefined ? {} : { winner }),
    ...(beforePass === undefined ? {} : { beforePass }),
  };
}
