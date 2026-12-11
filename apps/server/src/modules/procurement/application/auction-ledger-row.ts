/**
 * @module 책임: 공고 장부 한 줄(공고 × 사업장)의 판정 규칙 — 하한·낙찰(관측된 낙찰 결정, 없으면 하한 위 최저와 단독입찰 규칙)·내 값·eatbid 값과 그 이용권 판정·이용권 전
 * 값, 그리고 기초금액 대비 %와 원 금액을 만드는 한 식 — 을 소유한다.
 *
 * 화면마다 따로 세던 숫자가 7곳에서 어긋났다(#307). 그래서 비교는 모두 투찰률(예정가격 대비 %) 정수 산술로 하고, 화면에 보일 값은
 * 기초금액 대비 %(소수 넷째, 반올림) 하나와 그 %에서 `올림(기초금액 × % / 100)` 한 원 금액으로만 낸다. 보이는 소수로 비교하면
 * 반올림 하나가 하한 위·아래를 뒤집는다.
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
import { learnedFirmAt, type LedgerAccountFirms } from "../domain/learned-firm-history";
import { multipleText } from "../domain/market-position-pick";
import type { AccountPassPeriod, AuctionLedgerFactRecord } from "./auction-ledger-reader";
import type { LearnedPickLookup, LearnedPickModelRecord } from "./learned-pick-reader";

/**
 * 장부 규칙의 판이다. 낙찰 정의·값 환산·이용권 판정 가운데 하나라도 바꾸면 올린다 — 같은 판이면 같은 사실에서 같은 줄이 나와야
 * 지표를 되짚을 수 있다(AGENTS 7).
 */
export const AUCTION_LEDGER_CALCULATION_VERSION = "auction-ledger-3";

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

/** 낙찰 업체다. 이름은 표시용 관측 라벨이라 없을 수 있다. */
export interface LedgerWinner {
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

/**
 * 투찰률(예정가격 대비 %, 소수 셋째)을 기초금액 대비 %(소수 넷째)로 옮긴다: 투찰률 × 예정가격 ÷ 기초금액, 반올림. 하한율도 같은 길로
 * 이 공고 하한이 된다. 기초금액이 0이면 옮길 수 없다.
 */
export function baseRelativeOf(rate: string, plannedAmount: Money, baseAmount: Money): BaseRelativeBidRate | null {
  const base = scaled(baseAmount.amount, 2);
  if (base <= 0n) return null;
  // 소수 셋째 × 10 = 소수 넷째. 반올림은 2배 더해 나누는 정수 산술이다.
  const numerator = scaled(rate, 3) * scaled(plannedAmount.amount, 2) * 10n;
  const coefficient = (numerator * 2n + base) / (base * 2n);
  return baseRelativeBidRate(canonicalDecimal(decimalText(coefficient, 4), 4));
}

/** 값 환산이 읽는 금액 칸이다. 회차 사실만 가진 조회(업체 칸 없음)도 같은 식을 쓰도록 업체 칸을 요구하지 않는다. */
type LedgerAmounts = Pick<AuctionLedgerFactRecord, "baseAmount" | "plannedAmount">;

function valueOf(rate: string | null, fact: LedgerAmounts): LedgerValue | null {
  if (rate === null || fact.plannedAmount === null) return null;
  const relative = baseRelativeOf(rate, fact.plannedAmount, fact.baseAmount);
  return relative === null ? null : { rate: relative, amount: ledgerAmount(fact.baseAmount, relative) };
}

/** 투찰률 둘이 같은 값인가. 소수 셋째 자리까지 정수로 맞춰 견준다 — 문자열 꼴(`90.5`·`90.500`)이 달라도 같은 값이다. */
export function sameRate(left: string, right: string): boolean {
  return scaled(left, 3) === scaled(right, 3);
}

/**
 * 결과는 관측을 먼저, 계산을 나중에 읽는다(AGENTS 3).
 *
 * 1. eaT가 낸 낙찰 결정이 이 revision에 관측돼 있으면 그것이 결과다. 하한 위 최저는 최저가(003) 공고의 근사일 뿐이고, 적격심사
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
  "awardDecision" | "floorRate" | "rosterObserved" | "lowestValidRate" | "validSupplierCount" | "soloBid"
>;

export function roundOutcomeOf(fact: LedgerRoundOutcomeFacts): LedgerOutcome {
  if (fact.awardDecision !== null) return { state: "awarded", winning: valueOf(fact.awardDecision.awardedRate, fact) };
  if (fact.floorRate === null || !fact.rosterObserved) return { state: "undetermined" };
  if (fact.lowestValidRate === null) return { state: "failed" };
  if (fact.validSupplierCount === 1) {
    if (fact.soloBid === "not-allowed") return { state: "failed" };
    if (fact.soloBid === null) return { state: "undetermined" };
  }
  return { state: "awarded", winning: valueOf(fact.lowestValidRate, fact) };
}

/** 낙찰은 결과 판정과 같은 길로 가린다 — 결과가 낙찰이 아니면 이 업체도 낙찰이 아니다. */
function wonBy(fact: AuctionLedgerFactRecord, outcome: LedgerOutcome): boolean {
  if (outcome.state !== "awarded") return false;
  if (fact.awardDecision !== null) return fact.awardDecision.supplierPartyId === fact.supplierPartyId;
  // 한 업체가 여러 줄을 냈으면 가장 낮은 줄이 하한 아래여도 다른 줄이 하한 위 최저일 수 있다. 낙찰은 하한 위 줄로 가린다.
  return fact.ownLowestValidRate !== null && fact.lowestValidRate !== null && sameRate(fact.ownLowestValidRate, fact.lowestValidRate);
}

function ownOf(fact: AuctionLedgerFactRecord, outcome: LedgerOutcome): LedgerOwnBid | null {
  if (fact.ownBidCount === 0) return null;
  const rate = fact.ownLowestRate;
  return {
    value: valueOf(rate, fact),
    belowFloor: rate === null || fact.floorRate === null ? null : scaled(rate, 3) < scaled(fact.floorRate, 3),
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
  return { label: fact.winnerParty.label };
}

function monthStart(month: KstMonth): Temporal.Instant {
  return Temporal.PlainDate.from(kstMonthFirstDayText(month)).toZonedDateTime(KST_TIME_ZONE).toInstant();
}

/**
 * 장부의 eatbid 칸은 "이 계정이 이 줄의 공고에서 이 업체에 학습 맞춤 값을 받았나"다(ADR 0090 결정 10 조각 A). 둘 다 맞아야 안이다.
 * - 이용권은 개찰 KST 달 단위다. 그 달 어느 순간이라도 이용권이 있었으면 그 달 공고는 안일 수 있다. 시작 시각으로 공고 하나하나를
 *   자르면 같은 달 성적이 시작 날짜에 따라 반쪽이 되어 달끼리 견줄 수 없다.
 * - 장부 줄이 찍힌 시각(개찰 시각)에 이 업체가 계정의 값 받는 업체였다(`learnedFirmAt`, 그 시각의 지정 이력으로 오늘 값 판정과 같은
 *   `learnedFirmOf`). 개찰 시각이 그 달의 이용권 기간 밖이면 기간 안의 가장 가까운 시각으로 본다. 집 안의 나머지 사업장은 조율 B0를 받으므로, 이용권만 보고 안으로 세면 다른 계정에서 계산된 학습 값으로 이 계정
 *   성적을 부풀린다. 지금의 값 받는 업체 하나로 지난 줄을 가르지 않는다 — 운영자가 지정을 바꾸는 순간 지난 장부가 뒤집힌다.
 * 옛 업체별 스위치(`app.learned_pick_enablement`)는 보지 않는다. 값은 이용권만으로 나가므로(ADR 0089 결정 3) 스위치 줄이 없는 새
 * 계정이 장부에서 빠지면 안 된다.
 */
export function insidePass(
  periods: readonly AccountPassPeriod[],
  account: LedgerAccountFirms,
  supplierPartyId: bigint,
  openedAt: Temporal.Instant,
): boolean {
  const month = kstMonthOf(openedAt);
  const monthFrom = monthStart(month);
  const monthBefore = monthStart(shiftKstMonth(month, 1));
  return periods.some((period) => {
    const from = Temporal.Instant.compare(period.startsAt, monthFrom) > 0 ? period.startsAt : monthFrom;
    const before = Temporal.Instant.compare(period.endsAt, monthBefore) < 0 ? period.endsAt : monthBefore;
    if (Temporal.Instant.compare(from, before) >= 0) return false;
    // 개찰 시각이 그 달의 이용권 기간 밖이면 기간 안의 가장 가까운 시각으로 본다. 이용권이 끝난 뒤 바꾼 지정이 같은 달의 다른 업체를
    // 안으로 만들면, 이용권 기간에 값을 받은 적 없는 업체의 줄에 다른 계정 몫 학습 값이 실린다.
    const at = Temporal.Instant.compare(openedAt, from) < 0
      ? from
      : Temporal.Instant.compare(openedAt, before) >= 0 ? before.subtract({ nanoseconds: 1 }) : openedAt;
    return learnedFirmAt(account, at) === supplierPartyId;
  });
}

/**
 * 장부 줄 하나가 이 계정에서 어느 몫인가다. `inside-pass`는 eatbid 값을 받은 줄이다. 이용권 밖 줄 가운데 개찰 시각에 이 계정의 값 받는
 * 업체였을 업체(`learnedFirmAt`)의 줄만 `before-pass`다 — 이용권이 있었다면 그 업체가 학습 값을 받았을 것이기 때문이다. 나머지(형제 사업장)는
 * 이용권이 있었어도 집 안 조율 값을 받았을 줄이라 `elsewhere`다. 형제 사업장 업체를 다른 계정이 값 받는 업체로 두면 학습 값이 계산되어
 * 있지만, 그 값은 이 계정의 "이용권 전" 값이 아니다(#615, ADR 0093 결정 7).
 */
export type LedgerShare = "inside-pass" | "before-pass" | "elsewhere";

export function ledgerShareOf(
  periods: readonly AccountPassPeriod[],
  account: LedgerAccountFirms,
  supplierPartyId: bigint,
  openedAt: Temporal.Instant,
): LedgerShare {
  if (insidePass(periods, account, supplierPartyId, openedAt)) return "inside-pass";
  return learnedFirmAt(account, openedAt) === supplierPartyId ? "before-pass" : "elsewhere";
}

/**
 * eatbid 값은 개찰 달보다 먼저 계산해 둔 학습 맞춤 값만이다(ADR 0076). 오늘 화면이 물러설 때 내는 지금 계산식 값은 장부에 넣지 않는다
 * — 그 값은 지금 시각의 맞춤 창으로 다시 고른 것이라 "그때 계산해 둔 값"이 아니다. 이용권 판정이 먼저다: 이용권 밖 공고는 값이 있어도
 * 내지 않는다.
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
 * 이용권 밖 공고의 이용권 전 값이다(#394). eatbid 값과 같은 길(하한율 90, 개찰 달 모형의 값 줄, 공고 입력이 그대로)로 고르고, 모형의
 * 학습 끝 달이 개찰 달보다 앞설 때만 낸다 — 그래야 "그 달이 오기 전에 미리 계산해 둔 값"이다. 학습 기간이 개찰 달에 닿은 모형의 값은
 * 결과를 본 뒤의 값이라 내지 않는다. 이용권 안 공고는 이미 `eatbid`가 값을 내므로 null이고, 이 계정의 값 받는 업체가 아니었을 줄도
 * null이다(`LedgerShare`).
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
export type LedgerRowFacts = Omit<AuctionLedgerRowRecord, "registeredBusinessId" | "eatbid" | "winner" | "beforePass">;

export function ledgerRowFacts(fact: AuctionLedgerFactRecord): LedgerRowFacts {
  const floorRate = fact.floorRate;
  const outcome = roundOutcomeOf(fact);
  return {
    auctionAttemptId: fact.auctionAttemptId,
    openedAt: fact.openedAt,
    openedMonth: kstMonthOf(fact.openedAt),
    organizationId: fact.organizationId,
    organizationLabel: fact.organizationLabel,
    displayBidNo: fact.displayBidNo,
    title: fact.title,
    baseAmount: fact.baseAmount,
    floorRate,
    floor: valueOf(floorRate, fact),
    bidderCount: fact.bidderCount,
    outcome,
    own: ownOf(fact, outcome),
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
