import { describe, expect, test } from "bun:test";

import {
  auctionLedgerV1Operations,
  businessAuctionLedgerQuerySchema,
  organizationAuctionLedgerQuerySchema,
} from "./auction-ledger.operations";
import { auctionLedgerV1ResponseSchema } from "./auction-ledger.response";

const rate = (value: string) => ({ value, unit: "percentage-points" as const });
const won = (amount: string) => ({ amount, currency: "KRW" as const });

const row = {
  auctionId: "120042",
  businessId: "3",
  openedAt: "2026-09-16T01:00:00Z",
  openedMonth: "2026-09",
  organization: { organizationId: "41", label: "진영대창초등학교" },
  displayBidNo: "E260909-658847-0",
  title: "2026년 10월 급식용 식재료 축산물 소액수의 견적제출 공고",
  baseAmount: won("8255500.00"),
  floorRate: rate("90.000"),
  floor: { rate: rate("90.8204"), amount: won("7497779.00") },
  bidderCount: 64,
  outcome: { state: "awarded", winning: { rate: rate("90.8498"), amount: won("7500207.00") } },
  own: { value: { rate: rate("89.6850"), amount: won("7403996.00") }, belowFloor: true, won: false },
  eatbid: { state: "value", value: { rate: rate("90.8640"), amount: won("7501380.00") }, modelVersion: "207040fa1412" },
};

const response = {
  asOf: "2026-12-08T00:00:00Z",
  calculationVersion: "auction-ledger-1",
  window: { fromMonth: "2026-09", throughMonth: "2026-11" },
  basis: { roundSummaryBuildId: "629", learnedValueBuild: { buildId: "712", computedAt: "2026-12-01T00:00:00Z" } },
  businesses: [{ businessId: "3", linked: true }],
  counts: { rows: 1, awarded: 1, failed: 0, undetermined: 0 },
  rows: [row],
};

describe("공고 장부 계약", () => {
  test("장부 한 줄은 하한·낙찰·내 값·eatbid 값을 기초금액 대비 %와 원 금액 한 쌍으로 싣고 근거와 분모를 함께 낸다", () => {
    const parsed = auctionLedgerV1ResponseSchema.parse(response);
    expect(parsed.rows[0]?.floor?.rate.value).toBe("90.8204");
    expect(parsed.counts.rows).toBe(parsed.counts.awarded + parsed.counts.failed + parsed.counts.undetermined);
  });

  test("값 없음 까닭은 입금 확인 전과 계산 전 둘뿐이고 유찰·판정 불가는 낙찰 값을 싣지 않는다", () => {
    const withRow = (patch: Record<string, unknown>) => ({ ...response, rows: [{ ...row, ...patch }] });
    expect(auctionLedgerV1ResponseSchema.parse(withRow({ eatbid: { state: "none", reason: "outside-pass" } })).rows[0]?.eatbid)
      .toEqual({ state: "none", reason: "outside-pass" });
    expect(() => auctionLedgerV1ResponseSchema.parse(withRow({ eatbid: { state: "none", reason: "unknown" } }))).toThrow();
    expect(() => auctionLedgerV1ResponseSchema.parse(withRow({ outcome: { state: "failed", winning: row.outcome.winning } }))).toThrow();
    expect(auctionLedgerV1ResponseSchema.parse(withRow({ outcome: { state: "undetermined" }, floorRate: null, floor: null, own: null }))
      .rows[0]?.own).toBeNull();
  });

  test("기초금액 대비 %는 소수 넷째 자리로만 받고 응답에 모르는 key가 있으면 거절한다", () => {
    const withRow = (patch: Record<string, unknown>) => ({ ...response, rows: [{ ...row, ...patch }] });
    expect(() => auctionLedgerV1ResponseSchema.parse(withRow({ floor: { rate: rate("90.82"), amount: won("7497779.00") } }))).toThrow();
    expect(() => auctionLedgerV1ResponseSchema.parse({ ...response, extra: true })).toThrow();
  });

  test("사업장별 장부는 개찰 KST 달 두 개로 창을 받고 두 경로는 같은 me resource의 서로 다른 operation이다", () => {
    expect(businessAuctionLedgerQuerySchema.parse({ fromMonth: "2026-09", throughMonth: "2026-11" }))
      .toEqual({ fromMonth: "2026-09", throughMonth: "2026-11" });
    expect(() => businessAuctionLedgerQuerySchema.parse({ fromMonth: "2026-9", throughMonth: "2026-11" })).toThrow();
    expect(() => businessAuctionLedgerQuerySchema.parse({ fromMonth: "2026-09" })).toThrow();
    const { getBusinessAuctionLedger, getOrganizationAuctionLedger } = auctionLedgerV1Operations;
    expect([getBusinessAuctionLedger.controllerPath, getBusinessAuctionLedger.handlerPath])
      .toEqual(["me", "businesses/:businessId/auction-ledger"]);
    expect([getOrganizationAuctionLedger.controllerPath, getOrganizationAuctionLedger.handlerPath])
      .toEqual(["me", "organizations/:organizationId/auction-ledger"]);
  });

  test("기관별 장부는 include=winner로만 낙찰 업체 칸을 받고 그 칸이 없는 옛 응답도 그대로 읽는다", () => {
    expect(organizationAuctionLedgerQuerySchema.parse({})).toEqual({});
    expect(organizationAuctionLedgerQuerySchema.parse({ include: "winner" })).toEqual({ include: ["winner"] });
    expect(() => organizationAuctionLedgerQuerySchema.parse({ include: "roster" })).toThrow();
    const withRow = (patch: Record<string, unknown>) => ({ ...response, rows: [{ ...row, ...patch }] });
    expect(auctionLedgerV1ResponseSchema.parse(response).rows[0]?.winner).toBeUndefined();
    expect(auctionLedgerV1ResponseSchema.parse(withRow({ winner: { name: "외부 업체" } })).rows[0]?.winner).toEqual({ name: "외부 업체" });
    expect(auctionLedgerV1ResponseSchema.parse(withRow({ winner: null })).rows[0]?.winner).toBeNull();
    expect(() => auctionLedgerV1ResponseSchema.parse(withRow({ winner: { name: "" } }))).toThrow();
  });

  test("기관별 장부는 include=winner-party로 낙찰 업체 id를 받고 id는 선행 0 없는 양의 정수 글만 읽는다", () => {
    expect(organizationAuctionLedgerQuerySchema.parse({ include: "winner-party" })).toEqual({ include: ["winner-party"] });
    const withWinner = (winner: Record<string, unknown>) => ({ ...response, rows: [{ ...row, winner }] });
    expect(auctionLedgerV1ResponseSchema.parse(withWinner({ name: "외부 업체", supplierPartyId: "42" })).rows[0]?.winner)
      .toEqual({ name: "외부 업체", supplierPartyId: "42" });
    expect(auctionLedgerV1ResponseSchema.parse(withWinner({ name: null, supplierPartyId: "42" })).rows[0]?.winner)
      .toEqual({ name: null, supplierPartyId: "42" });
    expect(() => auctionLedgerV1ResponseSchema.parse(withWinner({ name: "외부 업체", supplierPartyId: "042" }))).toThrow();
    expect(() => auctionLedgerV1ResponseSchema.parse(withWinner({ name: "외부 업체", supplierPartyId: 42 }))).toThrow();
  });
  test("사업장별 장부는 include=report로 줄마다 낙찰방식 참조를 받고 그 칸이 없는 옛 응답도 그대로 읽는다", () => {
    expect(businessAuctionLedgerQuerySchema.parse({ fromMonth: "2026-09", throughMonth: "2026-11", include: "report" }).include)
      .toEqual(["report"]);
    expect(() => businessAuctionLedgerQuerySchema.parse({ fromMonth: "2026-09", throughMonth: "2026-11", include: "winner" })).toThrow();
    const withRow = (patch: Record<string, unknown>) => ({ ...response, rows: [{ ...row, ...patch }] });
    const lowest = { codeValueId: "71", code: "003", scheme: "eat:award-method", label: "예정가격의 90% 이상 입찰가 중 최저가 낙찰" };
    expect(auctionLedgerV1ResponseSchema.parse(response).rows[0]?.awardMethod).toBeUndefined();
    expect(auctionLedgerV1ResponseSchema.parse(withRow({ awardMethod: lowest })).rows[0]?.awardMethod?.code).toBe("003");
    expect(auctionLedgerV1ResponseSchema.parse(withRow({ awardMethod: null })).rows[0]?.awardMethod).toBeNull();
    expect(() => auctionLedgerV1ResponseSchema.parse(withRow({ awardMethod: { code: "003" } }))).toThrow();
  });

  test("include는 한 값도 거듭 보낸 값도 받고 replay는 다시 계산한 값 칸을 옛 응답 없이도 읽는다(PDR-0034)", () => {
    expect(businessAuctionLedgerQuerySchema.parse({ fromMonth: "2026-09", throughMonth: "2026-11", include: ["report", "replay"] }).include)
      .toEqual(["report", "replay"]);
    expect(organizationAuctionLedgerQuerySchema.parse({ include: ["winner-party", "replay"] })).toEqual({ include: ["winner-party", "replay"] });
    const withRow = (patch: Record<string, unknown>) => ({ ...response, rows: [{ ...row, ...patch }] });
    expect(auctionLedgerV1ResponseSchema.parse(response).rows[0]?.replay).toBeUndefined();
    const replayed = { state: "value", value: row.floor, modelId: "k2", won: true, inSample: false };
    expect(auctionLedgerV1ResponseSchema.parse(withRow({ replay: replayed })).rows[0]?.replay?.state).toBe("value");
    expect(auctionLedgerV1ResponseSchema.parse(withRow({ replay: { state: "none", reason: "not-offered" } })).rows[0]?.replay)
      .toEqual({ state: "none", reason: "not-offered" });
    expect(() => auctionLedgerV1ResponseSchema.parse(withRow({ replay: { ...replayed, modelId: "m5" } }))).toThrow();
  });
});
