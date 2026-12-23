/**
 * @module 책임: 공개 query의 품목 거름(`items`·`itemUnknown`)을 application의 품목 거름(`AnalysisItemFilter`)으로 옮기는 한 규칙을 소유한다 — 분석
 * 조건, 학교 지난 회차, 자주 넣는 업체가 같은 뜻으로 거르게 한다(#1245).
 */
import type { AuctionItemAtom } from "@eatbid/contracts";

import type { AnalysisItemFilter } from "../../../../application/analysis-time-series-reader";

/** `only`는 품목 모름만, 원자는 OR, `include`는 원자와 품목 모름을 함께다. `only`와 원자를 함께 보내는 요청은 계약이 400으로 막는다. */
export function itemFilterOf(query: { readonly items?: readonly AuctionItemAtom[]; readonly itemUnknown?: "include" | "only" }): AnalysisItemFilter {
  if (query.itemUnknown === "only") return { kind: "unknown" };
  if (query.items === undefined) return { kind: "all" };
  return { kind: "atoms", atoms: query.items, unknown: query.itemUnknown === "include" };
}
