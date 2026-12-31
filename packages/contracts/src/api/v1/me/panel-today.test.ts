import { describe, expect, test } from "bun:test";

import { operationBudgets } from "../../../operations/operation-budgets";
import { publicHttpOperationRegistry } from "../../registry";
import { myPanelTodayV1Operations } from "./panel-today.operations";
import { maxPanelTodayNotices, myPanelTodayV1ResponseSchema } from "./panel-today.response";

const build = { buildId: null, sourceReleaseId: null, calcVersion: null, computedAt: null, coverage: null, regionScheme: null };
const notice = {
  auctionId: "7",
  organizationLabel: "가온중학교",
  itemLabel: "육류",
  floorRate: { value: "90.000", unit: "percentage-points" },
  closesAt: "2026-12-31T01:00:00Z",
  enteredBusinessIds: ["41"],
};
const body = {
  day: "2026-12-31",
  total: 140,
  notices: [notice, { ...notice, organizationLabel: null, itemLabel: null, floorRate: null, enteredBusinessIds: [] }],
  meta: { asOf: "2026-12-31T00:10:00Z", calculationVersion: "panel-today-1", snapshotBuild: build, firmRoundBuild: build },
};
const accepts = (value: unknown) => myPanelTodayV1ResponseSchema.safeParse(value).success;

describe("확장 패널 오늘 넣을 공고 operation 계약(#1556)", () => {
  test("공개 registry가 한 번만 갖고 예산 등급이 있으며 사업장도 공고번호도 받지 않는다", () => {
    expect(Object.values(publicHttpOperationRegistry).filter(({ operationId }) => operationId === "listMyPanelTodayNotices")).toHaveLength(1);
    expect(operationBudgets.listMyPanelTodayNotices).toBeDefined();
    expect(myPanelTodayV1Operations.listMyPanelTodayNotices.openApiPath).toBe("/api/v1/me/panel-today");
  });

  test("관측하지 못한 이름·품목·하한율은 비우고, 추천 값을 실으면 거절한다", () => {
    expect(accepts(body)).toBe(true);
    const value = { rate: { value: "90.0010", unit: "percentage-points" }, amount: { amount: "900010.00", currency: "KRW" } };
    expect(accepts({ ...body, notices: [{ ...notice, value }] })).toBe(false);
  });

  test("싣는 공고는 정한 수를 넘지 않고, 전체 건수는 그보다 클 수 있다", () => {
    const many = (count: number) => ({ ...body, notices: Array.from({ length: count }, () => notice) });
    expect(accepts(many(maxPanelTodayNotices))).toBe(true);
    expect(accepts(many(maxPanelTodayNotices + 1))).toBe(false);
  });
});
