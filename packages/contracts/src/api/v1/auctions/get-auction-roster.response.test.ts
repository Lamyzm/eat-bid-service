import { describe, expect, test } from "bun:test";
import { auctionRosterV1ResponseSchema } from "./get-auction-roster.response";
import { auctionV1Operations } from "./operations";

export const rosterFixture = () => ({
  auctionId: "5270", revisionId: "4708", state: "observed",
  rows: [{
    submissionId: "9007199254740993", rosterOrdinal: 0,
    supplier: { supplierPartyId: "10", sourceSupplierAccountId: "20", name: "검증 업체" },
    sourceCalculatedAmount: { amount: "1000000000000.01", currency: "KRW" }, submittedAmount: null,
    bidRate: { value: "100.001", unit: "percentage-points" },
    rank: 2, submittedAt: null,
    sourceStatus: { codeValueId: "30", code: "005", scheme: "eat:bid-status", label: "낙찰실패" },
    withdrawal: null
  }],
  award: null,
  meta: {
    rowCount: 1, sourceRosterSize: 2, observedAt: "2026-09-06T17:18:17.785575Z",
    provenance: { sourceSystem: "eat", observationId: "5052", normalizedRecordId: "4817", contentSha256: "a".repeat(64) }
  }
});

describe("회차 참여 명단 공개 계약", () => {
  test("큰 식별자와 금액 및 100을 넘는 관측 비율을 손실 없이 보존한다", () => {
    const data = rosterFixture();
    expect(auctionRosterV1ResponseSchema.parse(data)).toEqual(data);
  });
  test("관측 명단 크기와 응답 행 수를 서로 채워 넣지 않는다", () => {
    const parsed = auctionRosterV1ResponseSchema.parse(rosterFixture());
    expect(parsed.meta.sourceRosterSize).toBe(2);
    expect(parsed.meta.rowCount).toBe(1);
  });
  test("원본보다 긴 소수와 숫자로 바뀐 식별자를 거부한다", () => {
    const data = rosterFixture();
    expect(auctionRosterV1ResponseSchema.safeParse({ ...data, auctionId: 5270 }).success).toBe(false);
    data.rows[0]!.bidRate.value = "88.0001";
    expect(auctionRosterV1ResponseSchema.safeParse(data).success).toBe(false);
  });
  test("회차와 revision 경로를 operation 하나에서 파생한다", () => {
    const operation = auctionV1Operations.roster;
    expect(operation.buildPath({ path: { auctionId: "5270" }, query: {} })).toBe("/api/v1/auctions/5270/roster");
    expect(operation.querySchema.safeParse({ revisionId: "0" }).success).toBe(false);
  });
  test("추첨은 물을 때만 싣는 칸이라 기본 응답은 key 없이 통과한다", () => {
    const query = auctionV1Operations.roster.querySchema;
    expect(query.parse({ include: "draw" })).toEqual({ include: ["draw"] });
    expect(query.safeParse({ include: "values" }).success).toBe(false);
    const data = rosterFixture();
    const row = data.rows[0]!;
    const candidate = { sequence: "3", ratio: { value: "1.003000", unit: "ratio" }, amount: { amount: "10030000.00", currency: "KRW" }, selected: true };
    const published = {
      plannedAmount: { amount: "10010000.00", currency: "KRW" },
      floor: { rate: { value: "90.0900", unit: "percentage-points" }, amount: { amount: "9009000.00", currency: "KRW" } },
    };
    const drawn = { ...data, rows: [{ ...row, drawNumbers: ["3", "11"], belowFloor: false }], draw: { ...published, state: "observed", candidates: [candidate] } };
    expect(auctionRosterV1ResponseSchema.parse(drawn)).toEqual(drawn as never);
    expect(auctionRosterV1ResponseSchema.safeParse({ ...data, draw: { state: "pending" } }).success).toBe(true);
    // 후보를 옮기지 않은 공고도 예정가격과 하한은 싣고, 둘 다 모르면 null이다.
    expect(auctionRosterV1ResponseSchema.safeParse({ ...data, draw: { ...published, state: "not-observed" } }).success).toBe(true);
    expect(auctionRosterV1ResponseSchema.safeParse({ ...data, draw: { state: "not-observed", plannedAmount: null, floor: null } }).success).toBe(true);
    // 공개 전 상태에는 후보도 예정가격도 실을 자리가 없고, 관측했다면서 후보가 비면 거절한다.
    expect(auctionRosterV1ResponseSchema.safeParse({ ...data, draw: { state: "pending", ...published } }).success).toBe(false);
    expect(auctionRosterV1ResponseSchema.safeParse({ ...data, draw: { state: "pending", candidates: [candidate] } }).success).toBe(false);
    expect(auctionRosterV1ResponseSchema.safeParse({ ...data, draw: { ...published, state: "observed", candidates: [] } }).success).toBe(false);
  });
});
