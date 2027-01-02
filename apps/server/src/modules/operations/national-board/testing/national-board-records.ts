/** @module 책임: 전국 현황판 단위 시험이 함께 쓰는 지어낸 지역 코드·줄과, 한 스냅샷만 내는 가짜 reader다. */
import { CODE_SCHEME_NAMES } from "@eatbid/contracts";
import { Temporal } from "@eatbid/domain";

import type { IntakeNoticeFacts, IntakeResultFacts } from "../../application/intake-today-reader";
import type {
  NationalBoardReader,
  NationalBoardSnapshot,
  RegionCodeRecord,
  RegionCounts,
  SidoCodeRecord,
} from "../application/national-board-reader";

/** 2026-12-24(목) 14:20 KST다. */
export const NOW = Temporal.Instant.from("2026-12-24T05:20:00Z");
export const TODAY_START = Temporal.Instant.from("2026-12-23T15:00:00Z");
export const TOMORROW_START = Temporal.Instant.from("2026-12-24T15:00:00Z");

export const counts = (notices = 0, results = 0, openings = 0, opened = 0): RegionCounts => ({ notices, results, openings, opened });

export const sigungu = (id: number, label: string, active = true): RegionCodeRecord =>
  ({ codeValueId: BigInt(id), code: String(id), scheme: CODE_SCHEME_NAMES.auctionLocationSigungu, label, active });

export const sido = (id: number, label: string, shapeKey: string | readonly string[], sigungus: readonly RegionCodeRecord[], active = true): SidoCodeRecord =>
  ({ codeValueId: BigInt(id), code: String(id), scheme: CODE_SCHEME_NAMES.auctionLocationSido, label, active, shapeKeys: typeof shapeKey === "string" ? [shapeKey] : shapeKey, sigungus });

const base = (id: number) => ({
  auctionAttemptId: BigInt(id),
  organization: { organizationId: 41n, label: "가나초등학교" },
  title: `급식 식재료 구매 ${id}`,
  displayBidNo: `E261224-${id}`,
  sido: null,
  sigungu: null,
  baseAmount: null,
  floorRate: null,
  itemLabel: null,
});

export const noticeFacts = (id: number): IntakeNoticeFacts => ({ ...base(id), kind: "notices", closesAt: Temporal.Instant.from("2026-12-26T01:00:00Z"), opensAt: null });
export const resultFacts = (id: number): IntakeResultFacts =>
  ({ ...base(id), kind: "results", openedAt: Temporal.Instant.from("2026-12-24T04:00:00Z"), winner: null, awardedBidRate: null, listCount: null });

/** 시험이 고른 읽기만 채운다. 부르지 않아야 할 읽기를 부르면 시험이 깨진다. */
export function readerOf(snapshot: Partial<NationalBoardSnapshot>): NationalBoardReader {
  const unexpected = (name: string) => async () => { throw new Error(`${name}은 부르지 않는다`); };
  return {
    inSnapshot: (read) => read({
      builds: { notices: null, results: null },
      roundSummary: null,
      regionCodes: unexpected("regionCodes"),
      regionCounts: unexpected("regionCounts"),
      nextOpening: unexpected("nextOpening"),
      latestArrival: unexpected("latestArrival"),
      feedPage: unexpected("feedPage"),
      feedGroup: unexpected("feedGroup"),
      ...snapshot,
    }),
  };
}
