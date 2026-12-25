import { describe, expect, test } from "bun:test";
import { fixedClock, Temporal } from "@eatbid/domain";
import { Effect } from "effect";

import { area, bidAt, customers, lineOf, linked, readerOf, roundOf, snapshot } from "../testing/value-order.fixture";
import { GetValueOrderBoard } from "./get-value-order-board";
import { ListValueOrderNotices, type ValueOrderNoticesInput } from "./list-value-order-notices";
import type { ValueOrderReader } from "./value-order-reader";

const NOW = "2026-12-20T03:00:00Z";
const GIMHAE = area(15n, "경남/김해시");
const CHANGWON = area(16n, "경남/창원시");
const boardOf = (reader: ValueOrderReader, areaId: bigint | null = null, now = NOW) =>
  Effect.runPromise(new GetValueOrderBoard(snapshot, reader, customers, fixedClock(Temporal.Instant.from(now))).execute({ month: null, areaId }));
const EVERY: ValueOrderNoticesInput = { month: null, areaId: null, registeredBusinessId: null, multipleOnly: false, offset: 0, limit: 12 };
const noticesOf = (reader: ValueOrderReader, input: Partial<ValueOrderNoticesInput> = {}, now = NOW) =>
  Effect.runPromise(new ListValueOrderNotices(snapshot, reader, customers, fixedClock(Temporal.Instant.from(now))).execute({ ...EVERY, ...input }));

/** 고객 1은 공고 1·2, 고객 2는 공고 1을 열었다. 공고 1의 지역은 두 곳이고 공고 2는 지역을 관측하지 못했다. */
const month = {
  lines: [
    lineOf({ business: 11, attempt: 1, sequence: 1, at: "2026-12-05T01:00:00Z" }),
    lineOf({ business: 12, attempt: 1, sequence: 2, at: "2026-12-06T01:00:00Z", expected: ["0.01000000", "0.02000000"] }),
    lineOf({ business: 12, attempt: 2, sequence: 1, at: "2026-12-07T01:00:00Z", expected: null }),
    lineOf({ workspace: 2, business: 21, attempt: 1, sequence: 1, at: "2026-12-08T01:00:00Z" }),
  ],
  businesses: [linked(11, "해들푸드"), linked(12, "새벽유통"), linked(21, "두레식자재")],
  areas: new Map([[1n, [GIMHAE, CHANGWON]]]),
};

describe("값 배정 집계", () => {
  test("세 탭의 건수가 같은 배정에서 나오고 여러 지역 공고는 지역마다 센다", async () => {
    const board = await boardOf(readerOf(month));
    const list = await noticesOf(readerOf(month));
    expect(board.summary).toMatchObject({ noticeCount: 3, multipleBusinessNoticeCount: 1, mostOftenLater: { noticeCount: 2, laterCount: 1 } });
    expect(list.total).toBe(board.summary.noticeCount);
    expect(board.businesses.reduce((sum, row) => sum + row.noticeCount, 0)).toBe(list.notices.reduce((sum, row) => sum + row.assignments.length, 0));
    expect(board.areas.map((row) => [row.area?.label ?? null, row.noticeCount, row.businessCount, row.assignmentCount, row.multipleCustomerAuctionCount]))
      .toEqual([["경남/김해시", 2, 3, 3, 1], ["경남/창원시", 2, 3, 3, 1], [null, 1, 1, 1, 0]]);
  });

  test("기대가 많이 준 사업장부터 오고 기대를 저장하지 못한 줄은 평균에서 빠진 건수로 남는다", async () => {
    const { businesses } = await boardOf(readerOf(month));
    expect(businesses.map((row) => [Number(row.business.registeredBusinessId), row.expectation.changePercent, row.expectation.missingCount])).toEqual([[12, -50, 1], [11, 0, 0], [21, 0, 0]]);
    expect(businesses[0]).toMatchObject({ mainArea: { label: "경남/김해시" }, otherAreaCount: 1, orders: { first: 1, second: 1, thirdOrLater: 0 }, customer: { name: { text: "고객 1" } } });
  });

  test("지역으로 좁히면 사업장 줄만 줄고 요약과 지역 줄은 그대로다", async () => {
    const all = await boardOf(readerOf(month));
    const chosen = await boardOf(readerOf(month), 15n);
    expect(chosen.businesses.map((row) => [Number(row.business.registeredBusinessId), row.noticeCount])).toEqual([[12, 1], [11, 1], [21, 1]]);
    expect([chosen.summary, chosen.areas]).toEqual([all.summary, all.areas]);
  });

  test("배정이 없으면 0건과 빈 목록이고 첫 달을 지어내지 않는다", async () => {
    expect(await boardOf(readerOf({ lines: [], businesses: [] }))).toMatchObject({
      month: "2026-12", firstMonth: null, ruleVersions: [], summary: { noticeCount: 0, multipleBusinessNoticeCount: 0, mostOftenLater: null }, businesses: [], areas: [],
    });
  });
});

describe("다시 등록한 사업장", () => {
  test("같은 고객이 같은 사업자번호를 다시 등록해도 한 사업장으로 세고 혼자 연 공고를 두 곳이 열었다고 하지 않는다", async () => {
    const reader = readerOf({
      lines: [
        lineOf({ business: 11, attempt: 1, sequence: 1, at: "2026-12-05T01:00:00Z" }),
        lineOf({ business: 14, attempt: 1, sequence: 1, at: "2026-12-09T01:00:00Z", base: 1_100_000 }),
        lineOf({ workspace: 2, business: 21, attempt: 1, sequence: 1, at: "2026-12-10T01:00:00Z" }),
      ],
      businesses: [linked(11, "해들푸드"), { ...linked(11, "해들푸드"), registeredBusinessId: 14n }, { ...linked(11, "해들푸드"), registeredBusinessId: 21n }],
    });
    const board = await boardOf(reader);
    expect(board.summary).toMatchObject({ noticeCount: 2, multipleBusinessNoticeCount: 0 });
    expect(board.businesses.map((row) => Number(row.business.registeredBusinessId))).toEqual([14, 21]);
  });
});

describe("값이 나간 공고 목록", () => {
  test("정정된 기초금액으로 다시 받은 사업장은 마지막 줄 하나이고 앞 금액과 처음 연 시각이 남는다", async () => {
    const reader = readerOf({
      ...month,
      lines: [
        lineOf({ business: 11, attempt: 1, sequence: 1, at: "2026-12-05T01:00:00Z" }),
        lineOf({ business: 11, attempt: 1, sequence: 1, at: "2026-12-09T01:00:00Z", base: 1_100_000, amount: 980_100 }),
      ],
    });
    const { notices } = await noticesOf(reader);
    expect(notices).toHaveLength(1);
    expect(notices[0]).toMatchObject({ baseAmount: { amount: "1100000.00" }, assignments: [{ value: { amount: { amount: "980100.00" } }, earlierAmounts: [{ amount: "891000.00" }] }] });
    expect(notices[0]?.assignments[0]?.firstAssignedAt.toString()).toBe("2026-12-05T01:00:00Z");
    expect((await boardOf(reader)).businesses[0]).toMatchObject({ noticeCount: 1, orders: { first: 1 } });
  });

  test("사업장·지역·두 곳 이상 조건을 함께 걸고 쪽을 잘라도 전체 수는 그대로다", async () => {
    const reader = readerOf(month);
    const ids = async (input: Partial<ValueOrderNoticesInput>) => (await noticesOf(reader, input)).notices.map((row) => [Number(row.customer.workspaceId), Number(row.auctionAttemptId)]);
    expect(await ids({})).toEqual([[2, 1], [1, 2], [1, 1]]);
    expect(await ids({ registeredBusinessId: 12n })).toEqual([[1, 2], [1, 1]]);
    expect(await ids({ areaId: 15n })).toEqual([[2, 1], [1, 1]]);
    expect(await ids({ multipleOnly: true })).toEqual([[1, 1]]);
    expect(await noticesOf(reader, { offset: 1, limit: 1 })).toMatchObject({ total: 3, notices: [{ auctionAttemptId: 2n }] });
  });

  test("가장 큰 차이는 두 번째 이후 값 가운데서 고르고 혼자 연 공고는 비운다", async () => {
    const { notices } = await noticesOf(readerOf(month));
    expect(notices.map((row) => row.largestChangePercent)).toEqual([null, null, -50]);
  });

  test("기초금액 정정 뒤 앞서 받은 값을 이어받은 첫 번째 줄의 차이도 가장 큰 차이에 든다", async () => {
    const { notices } = await noticesOf(readerOf({
      ...month,
      lines: [
        lineOf({ business: 12, attempt: 1, sequence: 1, at: "2026-12-09T01:00:00Z", base: 1_100_000, expected: ["0.01000000", "0.02000000"] }),
        lineOf({ business: 11, attempt: 1, sequence: 2, at: "2026-12-10T01:00:00Z", base: 1_100_000 }),
      ],
    }));
    expect(notices[0]?.largestChangePercent).toBe(-50);
  });
});

describe("실제 투찰 결과", () => {
  const OPENED = "2026-12-15T05:00:00Z";
  const resultsOf = async (rounds: Parameters<typeof readerOf>[0]["rounds"], now = NOW, businesses = month.businesses) => {
    const { notices } = await noticesOf(readerOf({ ...month, businesses, ...(rounds === undefined ? {} : { rounds }) }), { multipleOnly: true }, now);
    return { notice: notices[0]!.result, floor: notices[0]!.floor, rows: notices[0]!.assignments.map((row) => [row.result, row.bid]) };
  };

  test("배정한 값이 하한선보다 낮아도 다른 금액을 넣어 낙찰받았으면 낙찰이고 넣은 금액을 함께 낸다", async () => {
    const found = await resultsOf([roundOf(1, OPENED, { lowestValid: "90.100", bids: new Map([[711n, bidAt("90.100", 901_000)], [712n, bidAt("89.100", 891_000)]]) })]);
    expect(found.rows).toMatchObject([["won", { rate: "90.1000", amount: { amount: "901000.00" }, sameAsAssigned: false }], ["below-floor", { sameAsAssigned: true }]]);
    expect(found.notice).toEqual({ state: "won", registeredBusinessId: 11n });
    expect(found.floor?.rate as string).toBe("90.0000");
  });

  test("명단에 없는 사업장만 안 넣음이고 넣었지만 진 사업장은 다른 업체 낙찰이다", async () => {
    const found = await resultsOf([roundOf(1, OPENED, { lowestValid: "90.050", bids: new Map([[712n, bidAt("90.700", 907_000)]]) })]);
    expect(found.rows).toMatchObject([["not-bid", null], ["other-won", { sameAsAssigned: false }]]);
    expect(found.notice).toEqual({ state: "other-won" });
  });

  test("유찰은 다른 업체 낙찰로 부르지 않는다", async () => {
    const found = await resultsOf([roundOf(1, OPENED, { lowestValid: null, validCount: 0, bids: new Map([[711n, bidAt("89.000", 890_000)]]) })]);
    expect([found.notice, found.rows[0]?.[0]]).toEqual([{ state: "failed" }, "failed"]);
    // 유찰 공고에는 명단이 오지 않는다. 누가 넣었는지 모르므로 안 넣음이라고 하지 않는다.
    const empty = await resultsOf([roundOf(1, OPENED, { lowestValid: null, observed: false, sourceFailed: true })]);
    expect([empty.notice, empty.rows]).toEqual([{ state: "failed" }, [["failed", null], ["failed", null]]]);
  });

  test("명단 공개 시각 전과 명단을 기다리는 하루는 결과 전이고, 그 뒤에도 못 읽으면 확인하지 못함이다", async () => {
    const observed = roundOf(1, OPENED, { lowestValid: "90.050" });
    const missing = roundOf(1, OPENED, { lowestValid: null, observed: false });
    expect((await resultsOf([observed], "2026-12-15T05:19:59Z")).notice).toEqual({ state: "pending" });
    expect((await resultsOf([missing], "2026-12-16T04:00:00Z")).rows).toEqual([["pending", null], ["pending", null]]);
    expect((await resultsOf([missing], "2026-12-16T05:00:00Z")).rows).toEqual([["unknown", null], ["unknown", null]]);
  });

  test("사업자번호가 업체 둘을 가리키면 안 넣음이나 다른 업체 낙찰로 단정하지 않는다", async () => {
    const conflicted = [{ ...month.businesses[0]!, supplier: { kind: "conflict" as const } }, ...month.businesses.slice(1)];
    const found = await resultsOf([roundOf(1, OPENED, { lowestValid: "90.050" })], NOW, conflicted);
    expect([found.notice, found.rows.map(([result]) => result)]).toEqual([{ state: "unknown" }, ["unknown", "not-bid"]]);
  });
});
