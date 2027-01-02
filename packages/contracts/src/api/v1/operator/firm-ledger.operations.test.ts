import { describe, expect, test } from "bun:test";

import { publicHttpOperationRegistry } from "../../registry";
import { operatorFirmLedgerV1Operations } from "./firm-ledger.operations";

const operation = operatorFirmLedgerV1Operations.getOperatorFirmLedger;
const schema = operation.successResponses[200].schema;
const rate = (text: string) => ({ value: text, unit: "percentage-points" as const });
const value = { rate: rate("89.1000"), amount: { amount: "891000.00", currency: "KRW" } };
const row = {
  auctionId: "1",
  openedAt: "2026-11-05T05:00:00Z",
  openedMonth: "2026-11",
  organization: { organizationId: "41", label: "남산초" },
  displayBidNo: null,
  title: null,
  baseAmount: { amount: "1000000.00", currency: "KRW" },
  floorRate: rate("90.000"),
  floor: { rate: rate("90.0000"), amount: { amount: "900000.00", currency: "KRW" } },
  bidderCount: 3,
  outcome: { state: "awarded", winning: null },
  own: { value, belowFloor: false, won: false },
  eatbid: { state: "value", kind: "formula", value, version: "2026-10-10" },
};
const response = {
  asOf: "2026-12-08T03:00:00Z",
  calculationVersion: "auction-ledger-2",
  window: { fromMonth: "2026-10", throughMonth: "2026-12" },
  basis: { roundSummaryBuildId: "601", learnedValueBuild: null },
  firm: { supplierPartyId: "7701", supplierLabel: "물금유통", businessNumber: "9000000016" },
  counts: { rows: 1, awarded: 1, failed: 0, undetermined: 0 },
  rows: [row],
};

describe("운영자 업체 장부 공개 계약", () => {
  test("운영자 resource 아래 업체 번호 경로로 등록된다", () => {
    expect(publicHttpOperationRegistry.some((entry) => entry.operationId === "getOperatorFirmLedger")).toBe(true);
    expect(operation.buildPath({ path: { supplierPartyId: "7701" }, query: { fromMonth: "2026-10", throughMonth: "2026-12" } }))
      .toBe("/api/v1/operator/firms/7701/auction-ledger?fromMonth=2026-10&throughMonth=2026-12");
  });

  test("계산식 값을 셈하지 말라는 query는 적었을 때만 주소에 실리고 다른 값은 받지 않는다", () => {
    const query = { fromMonth: "2026-10", throughMonth: "2026-12" };
    expect(operation.buildPath({ path: { supplierPartyId: "7701" }, query: { ...query, formula: "skip" } }))
      .toBe("/api/v1/operator/firms/7701/auction-ledger?formula=skip&fromMonth=2026-10&throughMonth=2026-12");
    expect(operation.querySchema.safeParse(query).success).toBe(true);
    expect(operation.querySchema.safeParse({ ...query, formula: "keep" }).success).toBe(false);
  });

  test("값 칸은 학습 값과 계산식 값을 종류로 가르고, 이용권 밖이라는 까닭은 받지 않는다", () => {
    expect(schema.parse(response)).toEqual(response);
    const learned = { ...row, eatbid: { ...row.eatbid, kind: "learned", version: "aaaaaaaaaaaa" } };
    expect(schema.safeParse({ ...response, rows: [learned] }).success).toBe(true);
    const outside = { ...row, eatbid: { state: "none", reason: "outside-pass" } };
    expect(schema.safeParse({ ...response, rows: [outside] }).success).toBe(false);
  });

  test("업체 장부 줄은 넣은 값이 늘 있고 사업장 id를 싣지 않는다", () => {
    expect(schema.safeParse({ ...response, rows: [{ ...row, own: null }] }).success).toBe(false);
    expect(schema.safeParse({ ...response, rows: [{ ...row, businessId: "3" }] }).success).toBe(false);
  });
});
