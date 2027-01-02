import { describe, expect, test } from "bun:test";

import { operationBudgets } from "../../../operations/operation-budgets";
import { publicHttpOperationRegistry } from "../../registry";
import { MY_PANEL_NOTICE_INCLUDES, myPanelNoticeQuerySchema, myPanelNoticeV1Operations } from "./panel-notice.operations";
import { maxPanelPastAwards, myPanelNoticeV1ResponseSchema, panelRecentYearMonths } from "./panel-notice.response";

const value = { rate: { value: "88.9120", unit: "percentage-points" }, amount: { amount: "8891200.00", currency: "KRW" } };
const past = { auctionId: "7", openedAt: "2026-11-20T05:00:00Z", winnerName: "라마식품", value };
const found = {
  auction: {
    auctionId: "9",
    organizationLabel: "가온중학교",
    title: "1월 식재료(육류) 구입",
    baseAmount: { amount: "10000000.00", currency: "KRW" },
    floorRate: { value: "90.000", unit: "percentage-points" },
    closesAt: "2026-12-28T01:00:00Z",
    openedAt: "2026-12-28T02:00:00Z",
  },
  pastAwards: { openedFrom: "2024-12-24T15:00:00Z", openedBefore: "2026-12-25T02:40:00Z", rows: [past] },
  meta: { asOf: "2026-12-25T03:00:00Z", calculationVersion: "panel-notice-1", roundSummaryBuildId: "61", replayBuildId: null },
};
const opened = {
  state: "opened",
  ...found,
  outcome: "awarded",
  floor: value,
  bidderCount: 27,
  belowFloorCount: 4,
  own: { result: "above-floor", value, place: 6, belowFloor: false },
  winner: { name: "라마식품", value },
  runnerUp: { name: null, value },
  eatbid: { state: "value", modelId: "k2", value, basis: "replay", verdict: "won" },
};
const accepts = (body: unknown) => myPanelNoticeV1ResponseSchema.safeParse(body).success;

describe("확장 패널 공고 기록 operation 계약(#1389)", () => {
  test("공개 registry가 한 번만 갖고 예산 등급이 있으며 path는 계약이 만든다", () => {
    const read = myPanelNoticeV1Operations.getMyPanelNotice;
    expect(Object.values(publicHttpOperationRegistry).filter(({ operationId }) => operationId === "getMyPanelNotice")).toHaveLength(1);
    expect(operationBudgets.getMyPanelNotice).toBeDefined();
    expect(read.buildPath({ path: { businessId: "41" }, query: { bidNo: "E261204-702470-0" } }))
      .toBe("/api/v1/me/businesses/41/panel-notice?bidNo=E261204-702470-0");
    expect(myPanelNoticeQuerySchema.safeParse({ bidNo: "2797346" }).success).toBe(false);
    expect(myPanelNoticeQuerySchema.safeParse({ bidNo: "E261204-702470-0", businessNumber: "1" }).success).toBe(false);
  });

  test("이용권이 없으면 상태만 받고 공고 사실을 함께 실으면 거절한다", () => {
    expect(accepts({ state: "no-pass" })).toBe(true);
    expect(accepts({ state: "no-pass", ...found })).toBe(false);
    expect(accepts({ state: "auction-not-found", auction: found.auction })).toBe(false);
  });

  test("열린·개찰 대기·개찰 상태는 공고·지난 낙찰을 함께 싣고 상태에 없는 칸은 거절한다", () => {
    expect(accepts({ state: "open", ...found })).toBe(true);
    expect(accepts({ state: "open", ...found, pastAwards: null })).toBe(true);
    expect(accepts({ state: "open", ...found, winner: null })).toBe(false);
    const waiting = {
      state: "waiting", ...found, rosterExpectedAt: "2026-12-28T02:20:00Z", bid: null, eatbid: { state: "none", reason: "not-computed" },
    };
    expect(accepts(waiting)).toBe(true);
    expect(accepts({ ...waiting, winner: null })).toBe(false);
    expect(accepts({ ...waiting, eatbid: { state: "value", modelId: "k2", value, basis: "at-close" } })).toBe(true);
    expect(accepts({ ...waiting, eatbid: { state: "value", modelId: "k2", value } })).toBe(false);
    expect(accepts({ state: "cancelled", ...found })).toBe(true);
    expect(accepts(opened)).toBe(true);
    // 단가로 적힌 공고는 넣은 것과 낙찰 업체를 알아도 값을 옮길 수 없다. 안 넣은 공고(null)와 다르다.
    expect(accepts({ ...opened, own: { result: "won", value: null, place: null, belowFloor: null }, winner: { name: "라마식품", value: null } })).toBe(true);
    expect(accepts({ ...opened, own: null })).toBe(true);
  });

  test("지난 낙찰은 정한 수를 넘지 않고, 판정은 값이 있을 때만 있다", () => {
    const rows = (count: number) => ({ ...found.pastAwards, rows: Array.from({ length: count }, () => past) });
    expect(accepts({ state: "open", ...found, pastAwards: rows(maxPanelPastAwards) })).toBe(true);
    expect(accepts({ state: "open", ...found, pastAwards: rows(maxPanelPastAwards + 1) })).toBe(false);
    expect(accepts({ ...opened, eatbid: { state: "none", reason: "floor-rate-excluded", verdict: "won" } })).toBe(false);
  });

  test("덧붙일 칸은 아는 이름만 받고 하나만 보내도 배열로 편다", () => {
    const query = (include: unknown) => myPanelNoticeQuerySchema.safeParse({ bidNo: "E261204-702470-0", include });
    expect(query("recent-year").data).toEqual({ bidNo: "E261204-702470-0", include: ["recent-year"] });
    expect(query([...MY_PANEL_NOTICE_INCLUDES]).success).toBe(true);
    expect(query("roster").success).toBe(false);
    expect(query([]).success).toBe(false);
    expect(myPanelNoticeV1Operations.getMyPanelNotice.buildPath({
      path: { businessId: "41" }, query: { bidNo: "E261204-702470-0", include: ["without-pass", "recent-year"] },
    })).toBe("/api/v1/me/businesses/41/panel-notice?bidNo=E261204-702470-0&include=without-pass&include=recent-year");
  });

  test("덧붙인 칸은 있어도 되고 없어도 되며, 최근 1년은 열두 달까지만 받는다", () => {
    const figures = {
      entered: 3, won: 1, aboveFloor: 1, belowFloor: 1, failed: 0, unknown: 0, rosterPending: 0,
      replay: { kind: "counted", compared: 3, won: 2, inSample: 0 },
    };
    const year = (months: number) => ({
      linked: true,
      total: { fromMonth: "2026-01", throughMonth: "2026-12", figures },
      months: Array.from({ length: months }, () => ({ month: "2026-12", figures })),
      meta: { asOf: "2026-12-25T03:00:00Z", calculationVersion: "periods-1", roundSummaryBuildId: "61", replayBuildId: "7" },
    });
    const extras = { pass: "none", enteredBusinessIds: ["41"], recentYear: year(panelRecentYearMonths) };
    const pastAwards = { ...found.pastAwards, rows: [{ ...past, wonBusinessId: "41" }, { ...past, wonBusinessId: null }] };
    expect(accepts({ state: "open", ...found, ...extras, pastAwards })).toBe(true);
    expect(accepts({ ...opened, ...extras })).toBe(true);
    expect(accepts({ state: "open", ...found, recentYear: year(panelRecentYearMonths + 1) })).toBe(false);
    expect(accepts({ state: "no-pass", pass: "none" })).toBe(false);

    // 견준 공고의 내 낙찰(#1707)은 따로 물은 요청에만 있고, 달은 최근 1년과 같이 열두 달까지다.
    const comparedWon = (months: number) => ({ total: 1, months: Array.from({ length: months }, () => ({ month: "2026-12", won: 1 })) });
    const withWon = (months: number) => ({ state: "open", ...found, recentYear: { ...year(12), comparedWon: comparedWon(months) } });
    expect(accepts(withWon(panelRecentYearMonths))).toBe(true);
    expect(accepts(withWon(panelRecentYearMonths + 1))).toBe(false);
    expect(MY_PANEL_NOTICE_INCLUDES).toContain("recent-year-compared-won");
  });
});
