/**
 * @module 책임: 결과 화면 장부 줄 하나의 결과 말(낙찰·하한 위·하한미달·유찰·결과 모름·명단 대기)을 장부 줄 사실에서 고르는 규칙을 소유한다.
 *
 * 화면은 이 말만 그린다. 화면이 `outcome`·`own`을 다시 조합해 판정하면 칩 건수(서버)와 줄 표지(화면)가 다른 규칙으로 갈린다.
 */
import type { LedgerRowFacts } from "./auction-ledger-row";

export type MyAuctionLedgerResult = "won" | "above-floor" | "below-floor" | "failed" | "unknown" | "roster-pending";

/**
 * 순서가 규칙이다.
 * 1. 명단에 이 업체 줄이 없는데(확장이 관측한 투찰만 있음) 명단 블록도 아직 관측하지 못했으면 `명단 대기`다. 명단을 관측했는데 줄이 없으면
 *    가릴 길이 없어 `결과 모름`이다 — 넣었다는 관측을 "안 넣음"으로 바꾸지 않는다.
 * 2. 낙찰이 먼저다. 장부 규칙(관측된 낙찰 결정 우선)이 이 업체를 낙찰자로 본 줄이다.
 * 3. 유찰은 회차 결과다. 혼자 하한 위였지만 단독입찰 허용안함으로 닫힌 공고도 유찰이다 — 그 업체에 `하한 위`라 적으면 진 공고로 읽힌다.
 * 4. 하한미달은 결과를 가리지 못한 회차에서도 단정한다. 하한율과 내 투찰률을 알면 이 업체가 낙찰자일 수 없다.
 * 5. 하한 위는 낙찰이 결정된 회차에서만이다. 결과를 가리지 못한 회차의 하한 위 투찰은 낙찰일 수도 있어 `결과 모름`이다(AGENTS 3).
 */
export function myAuctionLedgerResultOf(row: Pick<LedgerRowFacts, "outcome" | "own">, rosterObserved: boolean): MyAuctionLedgerResult {
  const { outcome, own } = row;
  if (own === null) return rosterObserved ? "unknown" : "roster-pending";
  if (own.won) return "won";
  if (outcome.state === "failed") return "failed";
  if (own.belowFloor === true) return "below-floor";
  if (outcome.state === "awarded" && own.belowFloor === false) return "above-floor";
  return "unknown";
}
