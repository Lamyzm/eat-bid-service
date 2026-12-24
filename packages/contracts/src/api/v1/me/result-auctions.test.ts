import { describe, expect, test } from "bun:test";

import { operationBudgets } from "../../../operations/operation-budgets";
import { publicHttpOperationRegistry } from "../../registry";
import { myResultAuctionsQuerySchema, myResultAuctionsV1Operations } from "./result-auctions.operations";
import { maxResultAuctionIds, myResultAuctionsV1ResponseSchema, resultAuctionsPageSize } from "./result-auctions.response";
import { VALUE_METHODS } from "./value-method-wins.response";

const list = myResultAuctionsV1Operations.listMyResultAuctions;
const parse = (query: unknown) => list.querySchema.safeParse(query);
const issuePaths = (query: unknown) => myResultAuctionsQuerySchema.safeParse(query).error?.issues.map((issue) => issue.path.join(".")) ?? [];

const won = (amount: string) => ({ amount, currency: "KRW" });
const value = (rate: string, amount: string) => ({ rate: { value: rate, unit: "percentage-points" }, amount: won(amount) });
const noMethods = { selected: null, k2: null, b0: null, v6: null };
const row = {
  auctionId: "8001",
  openedAt: "2026-11-10T02:00:00Z",
  organization: { organizationId: "41", label: "다래초등학교" },
  itemLabel: null,
  bidderCount: 9,
  baseAmount: won("1000000.00"),
  floorRate: { value: "88.000", unit: "percentage-points" },
  floor: value("88.1000", "881000.00"),
  winning: value("89.2000", "892000.00"),
  winner: { supplierPartyId: "9001", name: "가나푸드" },
  result: "above-floor",
  own: value("89.2420", "892420.00"),
  methods: { ...noMethods, selected: { value: value("89.1000", "891000.00"), won: true, belowFloor: false } },
  mine: [{ businessId: "3", value: value("89.2420", "892420.00"), result: "above-floor", methods: noMethods }],
};
const response = {
  fromMonth: "2026-11",
  throughMonth: "2026-11",
  rows: [row],
  days: [{ day: "2026-11-10", auctions: 1, won: 0 }],
  nextCursor: null,
  basis: { asOf: "2026-12-03T03:00:00Z", calculationVersion: "result-auctions-1", roundSummaryBuildId: "601", replayBuild: null },
};

describe("결과 공고 목록 operation 계약(#1244)", () => {
  test("공개 registry가 한 번만 갖고 analysis 등급이며 path는 계약이 만든다", () => {
    expect(publicHttpOperationRegistry.filter((operation) => operation.operationId === "listMyResultAuctions")).toHaveLength(1);
    expect(operationBudgets.listMyResultAuctions?.tier).toBe("analysis");
    expect(list.buildPath({ path: undefined, query: {} })).toBe("/api/v1/me/result-auctions");
    expect(list.buildPath({ path: undefined, query: { compare: "differs", method: "k2", include: ["counts"] } }))
      .toBe("/api/v1/me/result-auctions?compare=differs&include=counts&method=k2");
  });

  test("구간·사업장·거름·찾기·쪽은 모두 opt-in이고 한 값도 배열로 편다", () => {
    expect(parse(undefined)).toMatchObject({ success: true, data: {} });
    expect(parse({ businessId: "3", result: "won", q: "다래 육류", cursor: "8001" }))
      .toMatchObject({ success: true, data: { businessId: ["3"], result: "won", q: "다래 육류", cursor: "8001" } });
    expect(parse({ compare: "replay-only" }).success).toBe(true);
    expect(parse({ compare: "both", method: "v6" }).success).toBe(true);
    expect(parse({ ids: "8001" })).toMatchObject({ success: true, data: { ids: ["8001"] } });
    expect(parse({ include: "counts" })).toMatchObject({ success: true, data: { include: ["counts"] } });
    expect(parse({ include: ["counts", "title"] })).toMatchObject({ success: true, data: { include: ["counts", "title"] } });
  });

  test("거름 둘을 함께 고르거나 비교 없이 방식을 고르면 400 대상이다", () => {
    expect(issuePaths({ result: "won", compare: "differs" })).toEqual(["compare"]);
    expect(issuePaths({ method: "k2" })).toEqual(["method"]);
    expect(parse({ compare: "changed" }).success).toBe(false);
    expect(parse({ method: "national", compare: "differs" }).success).toBe(false);
    expect(issuePaths({ fromMonth: "2026-12", throughMonth: "2026-01" })).toEqual(["throughMonth"]);
    expect(parse({ throughMonth: "2017-11" }).success).toBe(false);
  });

  test("다시 읽기는 쪽·거름·찾기·건수와 함께 오지 못하고 상한이 있다", () => {
    expect(issuePaths({ ids: "8001", cursor: "8000" })).toEqual(["ids"]);
    expect(issuePaths({ ids: "8001", result: "won" })).toEqual(["ids"]);
    expect(issuePaths({ ids: "8001", compare: "differs" })).toEqual(["ids"]);
    expect(issuePaths({ ids: "8001", q: "다래" })).toEqual(["ids"]);
    expect(issuePaths({ ids: "8001", include: "counts" })).toEqual(["ids"]);
    expect(issuePaths({ ids: "8001", include: ["title", "counts"] })).toEqual(["ids"]);
    expect(parse({ ids: Array.from({ length: maxResultAuctionIds }, (_, index) => String(index + 1)) }).success).toBe(true);
    expect(parse({ ids: Array.from({ length: maxResultAuctionIds + 1 }, (_, index) => String(index + 1)) }).success).toBe(false);
  });

  test("공고 제목은 다시 읽기에서도 물을 수 있고 묻지 않은 줄에는 칸이 없다", () => {
    expect(parse({ ids: "8001", include: "title" })).toMatchObject({ success: true, data: { ids: ["8001"], include: ["title"] } });
    expect(Object.keys(myResultAuctionsV1ResponseSchema.parse(response).rows[0] ?? {})).not.toContain("title");
    for (const title of ["12월 급식용 식재료 구매", null]) {
      expect(myResultAuctionsV1ResponseSchema.parse({ ...response, rows: [{ ...row, title }] }).rows[0]?.title).toBe(title);
    }
  });

  test("찾기 글은 길이를 묶는다", () => {
    expect(parse({ q: "가".repeat(60) }).success).toBe(true);
    expect(parse({ q: "가".repeat(61) }).success).toBe(false);
    expect(parse({ q: "" }).success).toBe(false);
    // 빈칸만 든 글은 모든 공고에 맞으면서 기간 전체의 이름을 읽게 하므로 받지 않는다.
    expect(parse({ q: "   " }).success).toBe(false);
  });

  test("응답의 건수와 비교 건수는 optional이고 비교는 방식 넷을 늘 싣는다", () => {
    expect(myResultAuctionsV1ResponseSchema.parse(response)).toEqual(response);
    const counts = { total: 1, won: 0, aboveFloor: 1, belowFloor: 0, failed: 0, unknown: 0, rosterPending: 0 };
    const compare = VALUE_METHODS.map((method) => ({ method, compared: 1, replayOnly: method === "selected" ? 1 : 0, mineOnly: 0, both: 0 }));
    expect(myResultAuctionsV1ResponseSchema.parse({ ...response, counts, compare })).toEqual({ ...response, counts, compare });
    expect(myResultAuctionsV1ResponseSchema.safeParse({ ...response, counts, compare: compare.slice(0, 3) }).success).toBe(false);
    expect(resultAuctionsPageSize).toBe(120);
  });

  test("줄은 방식 넷의 값을 늘 싣고 사업장 기록이 하나 이상이다", () => {
    const { k2: _k2, ...missing } = row.methods;
    expect(myResultAuctionsV1ResponseSchema.safeParse({ ...response, rows: [{ ...row, methods: missing }] }).success).toBe(false);
    expect(myResultAuctionsV1ResponseSchema.safeParse({ ...response, rows: [{ ...row, mine: [] }] }).success).toBe(false);
    // 명단을 관측하지 못한 공고의 참여 수는 0이 아니라 null이다.
    expect(myResultAuctionsV1ResponseSchema.safeParse({ ...response, rows: [{ ...row, bidderCount: null }] }).success).toBe(true);
  });
});
