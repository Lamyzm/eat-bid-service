import { describe, expect, test } from "bun:test";

import { publicHttpOperationRegistry } from "../../registry";
import { myAuctionLedgerArrivalsV1ResponseSchema } from "./auction-ledger-arrivals.response";
import {
  myAuctionLedgerArrivalsQuerySchema,
  myAuctionLedgerQuerySchema,
  myAuctionLedgerV1Operations,
} from "./auction-ledger-mine.operations";
import { myAuctionLedgerRowSchema, myAuctionLedgerV1ResponseSchema } from "./auction-ledger-mine.response";

const value = { rate: { value: "88.1234", unit: "percentage-points" }, amount: { amount: "8812340.00", currency: "KRW" } };

const row = {
  auctionId: "7",
  businessId: "101",
  openedAt: "2026-11-18T02:00:00Z",
  openedMonth: "2026-11",
  organization: { organizationId: "3", label: "주촌초등학교" },
  displayBidNo: "20261118-01",
  title: "11월 육류",
  baseAmount: { amount: "10000000.00", currency: "KRW" },
  floorRate: { value: "90.000", unit: "percentage-points" },
  floor: value,
  bidderCount: 12,
  outcome: { state: "awarded", winning: value },
  own: { value, belowFloor: false, won: true },
  eatbid: { state: "none", reason: "outside-pass" },
  result: "won",
};

describe("계정 단위 장부 query(#924)", () => {
  test("달·사업장·결과·찾기·쪽 키·다시 읽을 id를 받고, 한 값도 배열로 편다", () => {
    expect(myAuctionLedgerQuerySchema.parse({ month: "2026-11", businessId: "101", result: "roster-pending", q: "주촌", cursor: "7-101" }))
      .toEqual({ month: "2026-11", businessId: ["101"], result: "roster-pending", q: "주촌", cursor: "7-101" });
    expect(myAuctionLedgerQuerySchema.parse({ ids: "7" })).toEqual({ ids: ["7"] });
  });

  test("결과 말은 여섯 갈래뿐이고 쪽 키는 공고-사업장 숫자 꼴만 받는다", () => {
    expect(myAuctionLedgerQuerySchema.safeParse({ result: "awarded" }).success).toBe(false);
    expect(myAuctionLedgerQuerySchema.safeParse({ cursor: "7" }).success).toBe(false);
    expect(myAuctionLedgerQuerySchema.safeParse({ cursor: "0-101" }).success).toBe(false);
    expect(myAuctionLedgerQuerySchema.safeParse({ month: "2026-13" }).success).toBe(false);
    expect(myAuctionLedgerQuerySchema.safeParse({ ids: Array.from({ length: 101 }, (_, index) => String(index + 1)) }).success).toBe(false);
  });

  test("개찰 전 줄은 include=before-opening 하나로만 부르고 다른 덧붙임 값은 받지 않는다(#1113)", () => {
    expect(myAuctionLedgerQuerySchema.parse({ include: "before-opening" })).toEqual({ include: ["before-opening"] });
    expect(myAuctionLedgerQuerySchema.safeParse({ include: "winner" }).success).toBe(false);
    expect(myAuctionLedgerQuerySchema.safeParse({ result: "before-opening" }).success).toBe(false);
  });

  test("개표판 하루는 include=opening-day로 부르고 개찰 전과 함께 보낼 수 있다(#1143)", () => {
    expect(myAuctionLedgerQuerySchema.parse({ include: "opening-day" })).toEqual({ include: ["opening-day"] });
    expect(myAuctionLedgerQuerySchema.parse({ include: ["before-opening", "opening-day"] })).toEqual({ include: ["before-opening", "opening-day"] });
  });

  test("하루 조건은 YYYY-MM-DD이고 함께 보낸 달과 같은 달이어야 하며 낙찰 업체 id는 include=winner-party로 부른다(#1242)", () => {
    expect(myAuctionLedgerQuerySchema.parse({ day: "2026-11-05" })).toEqual({ day: "2026-11-05" });
    expect(myAuctionLedgerQuerySchema.parse({ month: "2026-11", day: "2026-11-30" })).toEqual({ month: "2026-11", day: "2026-11-30" });
    const outside = myAuctionLedgerQuerySchema.safeParse({ month: "2026-11", day: "2026-12-01" });
    expect(outside.success).toBe(false);
    expect(outside.error?.issues.map((issue) => issue.path.join("."))).toEqual(["day"]);
    expect(myAuctionLedgerQuerySchema.safeParse({ day: "2026-11" }).success).toBe(false);
    expect(myAuctionLedgerQuerySchema.parse({ include: ["replay", "winner-party"] })).toEqual({ include: ["replay", "winner-party"] });
    expect(myAuctionLedgerQuerySchema.parse({ include: "item" })).toEqual({ include: ["item"] });
    expect(myAuctionLedgerQuerySchema.parse({ include: ["item", "collected"] })).toEqual({ include: ["item", "collected"] });
    expect(myAuctionLedgerV1Operations.getMyAuctionLedger.buildPath({ path: undefined, query: { day: "2026-11-05" } }))
      .toBe("/api/v1/me/auction-ledger?day=2026-11-05");
  });

  test("바뀐 줄은 보낸 회차 요약 build가 있어야 한다", () => {
    expect(myAuctionLedgerArrivalsQuerySchema.safeParse({ month: "2026-11" }).success).toBe(false);
    expect(myAuctionLedgerArrivalsQuerySchema.parse({ sinceBuildId: "40", businessId: "101" })).toEqual({ sinceBuildId: "40", businessId: ["101"] });
  });
});

describe("계정 단위 장부 응답(#924)", () => {
  test("줄은 장부 줄에 결과 말을 더한 꼴이다", () => {
    expect(myAuctionLedgerRowSchema.parse(row)).toEqual(row);
    expect(myAuctionLedgerRowSchema.safeParse({ ...row, result: undefined }).success).toBe(false);
    expect(myAuctionLedgerRowSchema.safeParse({ ...row, result: "명단 대기" }).success).toBe(false);
  });

  test("한 장은 달 칩·이용권·결과 칩 건수·쪽·근거를 싣는다", () => {
    const response = {
      month: "2026-11",
      months: [{ month: "2026-10", count: 0 }, { month: "2026-11", count: 1 }],
      pass: { state: "outside-pass" },
      businesses: [{ businessId: "101", linked: true }],
      summary: { total: 1, won: 1, aboveFloor: 0, belowFloor: 0, failed: 0, unknown: 0, rosterPending: 0 },
      rows: [row],
      nextCursor: null,
      meta: { asOf: "2026-11-18T03:00:00Z", calculationVersion: "auction-ledger-4", roundSummaryBuildId: "40", learnedValueBuild: null },
    };
    expect(myAuctionLedgerV1ResponseSchema.parse(response)).toEqual(response);
    expect(myAuctionLedgerV1ResponseSchema.safeParse({ ...response, pass: { state: "no-pass" } }).success).toBe(false);

    // 개찰 전 줄은 결과 말 없이 따로 싣는다. 결과 말을 붙이면 거른다 — 결과 union과 섞이지 않게(#1113).
    const { result: _result, ...beforeRow } = row;
    const before = { total: 3, rows: [{ ...beforeRow, outcome: { state: "undetermined" }, own: null }] };
    const withBefore = { ...response, beforeOpening: before };
    expect(myAuctionLedgerV1ResponseSchema.parse(withBefore)).toEqual(withBefore);
    expect(myAuctionLedgerV1ResponseSchema.safeParse({ ...response, beforeOpening: { total: 1, rows: [row] } }).success).toBe(false);

    // 개표판 줄은 결과 말이 난 줄과 개찰 전 줄을 kind로 가른다. 개찰 전 줄에 결과 말을 붙이면 거른다(#1143).
    const openingDay = {
      day: "2026-11-18",
      today: true,
      total: 2,
      rows: [
        { auctionId: "7", businessId: "101", openedAt: "2026-11-18T02:00:00Z", state: { kind: "opened", result: "won" } },
        { auctionId: "8", businessId: "101", openedAt: "2026-11-18T04:00:00Z", state: { kind: "before-opening" } },
      ],
    };
    expect(myAuctionLedgerV1ResponseSchema.parse({ ...response, openingDay })).toEqual({ ...response, openingDay });
    expect(myAuctionLedgerV1ResponseSchema.parse({ ...response, openingDay: null }).openingDay).toBeNull();
    const mixed = { ...openingDay, rows: [{ ...openingDay.rows[1], state: { kind: "before-opening", result: "won" } }] };
    expect(myAuctionLedgerV1ResponseSchema.safeParse({ ...response, openingDay: mixed }).success).toBe(false);
  });

  test("바뀐 줄은 공고·사업장 키만 싣거나 다시 읽기 하나다", () => {
    const rows = { kind: "rows", ids: [{ auctionId: "7", businessId: "101", arrivedAt: null }], throughBuildId: "41", asOf: "2026-11-18T03:00:00Z" };
    expect(myAuctionLedgerArrivalsV1ResponseSchema.parse(rows)).toEqual(rows);
    expect(myAuctionLedgerArrivalsV1ResponseSchema.safeParse({ ...rows, ids: [{ auctionId: "7", arrivedAt: null }] }).success).toBe(false);
    expect(myAuctionLedgerArrivalsV1ResponseSchema.parse({ kind: "reload", asOf: "2026-11-18T03:00:00Z" }).kind).toBe("reload");
  });

  test("두 operation은 공개 registry에 있고 path는 계약이 만든다", () => {
    const ids = publicHttpOperationRegistry.map((operation) => operation.operationId);
    expect(ids).toContain("getMyAuctionLedger");
    expect(ids).toContain("listMyAuctionLedgerArrivals");
    expect(myAuctionLedgerV1Operations.listMyAuctionLedgerArrivals.buildPath({ path: undefined, query: { sinceBuildId: "40" } }))
      .toBe("/api/v1/me/auction-ledger/arrivals?sinceBuildId=40");
  });
});
