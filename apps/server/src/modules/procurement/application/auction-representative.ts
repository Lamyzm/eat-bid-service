/**
 * @module 책임: 여러 사업장이 넣은 공고 하나를 대표하는 규칙 — 공고 결과(낙찰 > 하한 위 > 하한미달, 셋이 없으면 유찰 > 명단 대기 > 결과 모름),
 * 대표 값(낙찰인 값 → 하한 위 값 → 하한미달 값 → 하한과 견줄 수 없는 값 순서), 아깝게 놓친 차이와 그 기준 — 을 소유한다(PDR-0038 결정 9, #1244).
 *
 * 결과 기간 집계의 셈, 결과 공고 목록의 줄, 점 그림이 이 한 규칙을 쓴다. 화면마다 대표를 따로 고르면 같은 공고가 목록에서는 `하한 위`, 점
 * 그림에서는 `하한미달`로 보인다.
 */
import { percentagePointDifference, rateDifference, type PercentagePointDifference } from "../domain/percentage-point-difference";
import type { LedgerOwnBid, LedgerValue } from "./auction-ledger-row";
import type { MyAuctionLedgerResult } from "./my-auction-ledger-result";

/**
 * 공고 하나의 결과를 고르는 순서다. 낙찰 > 하한 위 > 하한미달이 세 결과이고, 셋이 없으면 유찰 > 명단 대기 > 결과 모름이다. 유찰은 공고의 사실이라
 * 사업장마다 같고, 명단 대기는 결과가 곧 올 공고라 결과 모름보다 앞에 둔다. 세 결과가 아닌 갈래는 넣은 공고에는 들지만 세 결과에는 들지 않는다 —
 * 그래서 `낙찰 + 하한 위 + 하한미달`이 넣은 공고와 다른 날을 화면이 그 갈래로 설명한다(PDR-0038 결정 9).
 */
export const AUCTION_RESULT_ORDER: readonly MyAuctionLedgerResult[] = ["won", "above-floor", "below-floor", "failed", "roster-pending", "unknown"];

/** 공고 하나의 결과다. 줄이 없으면 부르지 않는다. */
export function auctionResultOf(entries: readonly { readonly result: MyAuctionLedgerResult }[]): MyAuctionLedgerResult {
  let best = AUCTION_RESULT_ORDER.length - 1;
  for (const entry of entries) best = Math.min(best, AUCTION_RESULT_ORDER.indexOf(entry.result));
  return AUCTION_RESULT_ORDER[best] ?? "unknown";
}

/** 대표를 고를 값 하나다. `belowFloor`가 null이면 하한을 몰라 하한과 견줄 수 없는 값이다. */
export interface RankedValue {
  readonly value: LedgerValue;
  readonly won: boolean;
  readonly belowFloor: boolean | null;
}

/**
 * 공고 하나의 대표 값이다. 낙찰인 값 가운데 가장 낮은 값 → 하한 위 값 가운데 가장 낮은 값 → 하한미달 값 가운데 가장 높은 값 → 하한과 견줄 수
 * 없는 값 가운데 가장 낮은 값 순서로 고른다. 하한 위 값이 따로 있으면 하한미달 값이 대표가 되지 않는다 — 낙찰값에 더 가까운 하한미달 값을 고르면
 * 그 공고가 `하한미달`로 보인다. 낙찰인 값이 여럿이면 가장 낮은 값이라 값 방식 집계의 금액(`replayWin`)과 같다. 값이 없으면 null이다.
 */
export function representativeOf<Value extends RankedValue>(values: readonly Value[]): Value | null {
  const won = values.filter((value) => value.won);
  if (won.length > 0) return extreme(won, "lowest");
  const above = values.filter((value) => value.belowFloor === false);
  if (above.length > 0) return extreme(above, "lowest");
  const below = values.filter((value) => value.belowFloor === true);
  if (below.length > 0) return extreme(below, "highest");
  return values.length > 0 ? extreme(values, "lowest") : null;
}

/** 사업장 투찰들의 대표 값이다. 투찰 값이 없는 줄(확장 관측 줄, 값을 옮길 수 없는 공고)은 빼고 고른다. */
export function representativeOwnOf(owns: readonly (LedgerOwnBid | null)[]): LedgerValue | null {
  const values = owns.flatMap((own) => own === null || own.value === null ? [] : [{ value: own.value, won: own.won, belowFloor: own.belowFloor }]);
  return representativeOf(values)?.value ?? null;
}

/**
 * 값이 이 공고 하한 아래인가다. 하한은 장부 `floor`(하한율 × 예정가격을 기초금액 대비로 옮긴 값)이고, 모르면 null이다. 배수만 보고 정하지 않는다 —
 * 예정가격이 기초금액과 달라 같은 배수도 하한 위·아래가 갈린다.
 */
export function belowFloorOf(value: LedgerValue, floor: LedgerValue | null): boolean | null {
  return floor === null ? null : compareRates(value, floor) < 0;
}

/** `아깝게 놓친 공고`의 기준이다(%p, 기초금액 대비). 공개 계약 `resultNearMissWithinPp`와 같다. */
export const NEAR_MISS_WITHIN_PP = percentagePointDifference("0.1000");

/**
 * 아깝게 놓친 차이다: 하한 위 내 값 가운데 가장 낮은 값 − 낙찰값. 내 사업장이 낙찰한 공고, 하한 위 내 값이 없는 공고, 낙찰값을 모르는 공고는
 * 차이가 없다(null). 차이가 0보다 작을 수 있다(내 하한 위 값이 낙찰값보다 낮은데 eaT 결정이 다른 업체로 간 공고) — 그 판정은 `isNearMiss`가 한다.
 */
export function nearMissGapOf(
  entries: readonly { readonly result: MyAuctionLedgerResult; readonly own?: LedgerOwnBid | null; readonly winning?: LedgerValue | null }[],
): PercentagePointDifference | null {
  if (entries.some((entry) => entry.result === "won")) return null;
  const winning = entries.find((entry) => entry.winning !== null && entry.winning !== undefined)?.winning ?? null;
  const above = entries.flatMap((entry) => {
    const own = entry.own ?? null;
    return own !== null && own.value !== null && own.belowFloor === false ? [own.value] : [];
  });
  if (winning === null || above.length === 0) return null;
  const lowest = above.reduce((left, right) => (compareRates(right, left) < 0 ? right : left));
  return rateDifference(lowest.rate, winning.rate);
}

/** 차이가 0 이상 기준 이하인가다. 0보다 작은 차이는 값 차이로 놓친 공고가 아니라 세지 않는다(#1244 결정 D3). */
export function isNearMiss(gap: PercentagePointDifference | null): gap is PercentagePointDifference {
  if (gap === null) return false;
  const scaled = scaledDifference(gap);
  return scaled >= 0n && scaled <= scaledDifference(NEAR_MISS_WITHIN_PP);
}

/** 차이 둘을 견준다. 소수 넷째 고정 글이라 점을 뺀 정수로 견준다(`-0.1234` → -1234). */
export function compareDifferences(left: PercentagePointDifference, right: PercentagePointDifference): number {
  const a = scaledDifference(left);
  const b = scaledDifference(right);
  return a === b ? 0 : a < b ? -1 : 1;
}

/** 값 둘을 기초금액 대비 %로 견준다. 같은 공고라 기초금액이 같아 금액 순서와 같다. */
export function compareRates(left: LedgerValue, right: LedgerValue): number {
  const a = scaledRate(left.rate);
  const b = scaledRate(right.rate);
  return a === b ? 0 : a < b ? -1 : 1;
}

function extreme<Value extends RankedValue>(values: readonly Value[], side: "lowest" | "highest"): Value {
  return values.reduce((kept, next) => {
    const order = compareRates(next.value, kept.value);
    return (side === "lowest" ? order < 0 : order > 0) ? next : kept;
  });
}

function scaledRate(rate: string): bigint {
  const [whole, fraction = ""] = rate.split(".");
  return BigInt(`${whole}${fraction.padEnd(4, "0").slice(0, 4)}`);
}

function scaledDifference(difference: PercentagePointDifference): bigint {
  const negative = difference.startsWith("-");
  const [whole, fraction = ""] = (negative ? difference.slice(1) : difference).split(".");
  const scaled = BigInt(`${whole}${fraction.padEnd(4, "0").slice(0, 4)}`);
  return negative ? -scaled : scaled;
}
