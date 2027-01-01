import { describe, expect, test } from "bun:test";

import { operationBudgets } from "../../../operations/operation-budgets";
import {
  maxOrganizationHistoryRounds,
  myOrganizationBidsV1ResponseSchema,
  myOrganizationV1OperationRegistry,
  myOrganizationV1Operations,
  organizationDetailV1OperationRegistry,
  organizationDetailV1Operations,
  organizationRoundHistoryQuerySchema,
  organizationRoundHistoryV1ResponseSchema,
  organizationRoundsQuerySchema,
} from ".";

const history = organizationDetailV1Operations.listOrganizationRoundHistory;
const mine = myOrganizationV1Operations.listMyOrganizationBids;
const points = (value: string) => ({ value, unit: "percentage-points" as const });
const lineage = { buildId: null, sourceReleaseId: null, calcVersion: null, computedAt: null, coverage: null, regionScheme: null };
const at = { asOf: "2026-12-31T03:00:00Z", openedBefore: "2026-12-31T02:40:00Z" };

describe("학교의 처음 회차부터 지금까지 계약", () => {
  test("공개 조회와 개인 조회를 각자의 목록에 한 번씩 등록하고 등급을 선언한다", () => {
    expect(organizationDetailV1OperationRegistry.filter((operation) => operation.operationId === "listOrganizationRoundHistory")).toEqual([history]);
    expect(myOrganizationV1OperationRegistry.filter((operation) => operation.operationId === "listMyOrganizationBids")).toEqual([mine]);
    expect(operationBudgets["listOrganizationRoundHistory"]).toBeDefined();
    expect(operationBudgets["listMyOrganizationBids"]).toBeDefined();
  });

  test("기관 id로 두 주소를 만든다", () => {
    expect(history.buildPath({ path: { organizationId: "41" } })).toBe("/api/v1/organizations/41/round-history");
    expect(mine.buildPath({ path: { organizationId: "41" } })).toBe("/api/v1/me/organizations/41/bids");
  });

  test("기간은 받지 않고 품목 거름은 지난 회차와 같은 규칙으로 받는다", () => {
    expect(organizationRoundHistoryQuerySchema.parse({ items: "육류" })).toEqual({ items: ["육류"] });
    expect(organizationRoundHistoryQuerySchema.safeParse({ period: "24m" }).success).toBe(false);
    for (const query of [{ items: "없는품목" }, { itemUnknown: "1" }, { items: "육류", itemUnknown: "1" }]) {
      expect(organizationRoundHistoryQuerySchema.safeParse(query).success).toBe(organizationRoundsQuerySchema.safeParse({ period: "24m", ...query }).success);
    }
  });

  test("모르는 낙찰값과 하한은 null이고 0이나 빈 칸으로 적지 않는다", () => {
    const round = { auctionId: "9001", openedAt: "2019-04-02T02:00:00Z", winning: null, floor: points("88.0000") };
    const response = { rounds: [round], meta: { ...at, lineage, sampleCount: 1, collected: null } };
    expect(organizationRoundHistoryV1ResponseSchema.parse(response)).toEqual(response);
    const { winning: _winning, ...missing } = round;
    expect(organizationRoundHistoryV1ResponseSchema.safeParse({ ...response, rounds: [missing] }).success).toBe(false);
  });

  test("상한을 넘는 회차를 싣지 못하고 잘린 응답은 전체 수를 말한다", () => {
    const round = { auctionId: "9001", openedAt: "2019-04-02T02:00:00Z", winning: points("89.1000"), floor: points("88.0000") };
    const cut = (length: number) => ({
      rounds: Array.from({ length }, () => round),
      meta: { ...at, lineage, sampleCount: maxOrganizationHistoryRounds + 1, collected: null },
    });
    expect(organizationRoundHistoryV1ResponseSchema.safeParse(cut(maxOrganizationHistoryRounds)).success).toBe(true);
    expect(organizationRoundHistoryV1ResponseSchema.safeParse(cut(maxOrganizationHistoryRounds + 1)).success).toBe(false);
  });

  test("학교의 공개 응답에 내 사업장 값을 싣지 못한다", () => {
    const response = { rounds: [], meta: { ...at, lineage, sampleCount: 0, collected: null } };
    expect(organizationRoundHistoryV1ResponseSchema.safeParse(response).success).toBe(true);
    expect(organizationRoundHistoryV1ResponseSchema.safeParse({ ...response, businesses: [] }).success).toBe(false);
  });

  test("원본 업체로 이어지지 않은 사업장은 안 넣은 사업장과 구분된다", () => {
    const business = (businessId: string, linked: boolean) => ({ businessId, linked, bids: [], sampleCount: 0 });
    const response = { businesses: [business("301", true), business("302", false)], meta: { ...at, roundSummaryBuildId: "601" } };
    expect(myOrganizationBidsV1ResponseSchema.parse(response)).toEqual(response);
  });
});
