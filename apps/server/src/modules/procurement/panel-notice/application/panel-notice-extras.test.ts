import { describe, expect, test } from "bun:test";
import { myPanelNoticeV1ResponseSchema, type MyPanelNoticeV1Response } from "@eatbid/contracts";
import { Temporal } from "@eatbid/domain";

import { linked } from "../../../../../fixtures/get-my-bid-board.fixture";
import { RegisteredBusinessForbidden } from "../../../account/application/account-repository";
import { kstMonth, kstMonthsBetween } from "../../domain/kst-month";
import type { MyAuctionOutcomeRecord } from "../../application/auction-outcome";
import type { MyResultPeriodsRecord } from "../../application/get-my-result-periods";
import type { ResultFigures } from "../../application/result-period-tally";
import { toMyResultPeriodsResponse } from "../../presentation/http/my-result-periods.presenter";
import { toMyPanelNoticeResponse } from "../presentation/http/panel-notice.presenter";
import { amountOf, auction, BUSINESS, givenValue, harness } from "../testing/panel-notice-harness.fixture";
import { panelRound } from "../testing/panel-round.fixture";
import { NO_PANEL_NOTICE_INCLUDES } from "./panel-notice-extras";

const EVERY = { withoutPass: true, myBusinesses: true, recentYear: true, itemLabel: true };
const BEFORE_CLOSE = { open: true, now: "2026-11-05T03:00:00Z" };
const AFTER_CLOSE_WAITING = {
  now: "2026-11-05T04:30:00Z",
  outcome: { state: "not-opened", rosterExpectedAt: null, beforeOpening: { rows: [] } } as never,
};

const figures = (won: number, replayWon: number): ResultFigures => ({
  entered: 20, won, aboveFloor: 10, belowFloor: 20 - 10 - won, failed: 0, unknown: 0, rosterPending: 0,
  replay: { kind: "counted", compared: 18, won: replayWon, inSample: 0 },
});
const MONTHS = kstMonthsBetween(kstMonth("2025-12"), kstMonth("2026-11")).map((month, index) => ({ month, figures: figures(index % 3, index % 4) }));
const TOTAL = { fromMonth: kstMonth("2025-12"), throughMonth: kstMonth("2026-11"), figures: figures(3, 5) };
const PERIODS: MyResultPeriodsRecord = {
  asOf: Temporal.Instant.from("2026-11-05T03:00:00Z"),
  calculationVersion: "periods-1+ledger-1",
  span: { fromMonth: TOTAL.fromMonth, throughMonth: TOTAL.throughMonth },
  months: MONTHS,
  years: [],
  total: TOTAL,
  daysOfMonth: null,
  reports: [],
  businesses: [{ registeredBusinessId: BUSINESS.registeredBusinessId, linked: true, months: MONTHS, years: [], total: TOTAL }],
  comparedWon: null,
  nearMiss: null,
  points: null,
  roundSummaryBuildId: 601n,
  replayBuild: { buildId: 5441n, computedAt: Temporal.Instant.from("2026-11-04T18:00:00Z") },
};

async function responseOf(options: Parameters<typeof harness>[0]): Promise<MyPanelNoticeV1Response> {
  return myPanelNoticeV1ResponseSchema.parse(toMyPanelNoticeResponse(await harness(options).run()));
}
type Found = Exclude<MyPanelNoticeV1Response, { state: "no-pass" | "auction-not-found" }>;
async function foundOf(options: Parameters<typeof harness>[0]): Promise<Found> {
  const response = await responseOf(options);
  if (!("auction" in response)) throw new Error(`공고를 찾아야 한다: ${response.state}`);
  return response;
}

describe("패널 공고 기록 — 배포된 확장이 읽는 응답", () => {
  // 배포된 확장은 응답을 strict로 읽어 모르는 key가 하나만 있어도 버린다. 이 목록이 늘면 그 확장의 패널이 비므로, 새 칸은 물은 요청에만 싣는다(#1556).
  const COMMON = ["auction", "meta", "pastAwards", "state"];
  const KEYS = {
    open: COMMON,
    cancelled: COMMON,
    waiting: [...COMMON, "bid", "eatbid", "rosterExpectedAt"],
    opened: [...COMMON, "belowFloorCount", "bidderCount", "eatbid", "floor", "outcome", "own", "runnerUp", "winner"],
  };
  const cases: readonly [keyof typeof KEYS, Parameters<typeof harness>[0]][] = [
    ["open", BEFORE_CLOSE],
    ["cancelled", { auction: auction({ status: "공고취소" }) }],
    ["waiting", AFTER_CLOSE_WAITING],
    ["opened", {}],
  ];

  test("덧붙일 칸을 묻지 않은 요청은 모든 상태에서 예전 key만 받고 새 자료를 읽지 않는다", async () => {
    for (const [state, options] of cases) {
      const subject = harness(options);
      const response = toMyPanelNoticeResponse(await subject.run()) as Found;
      expect(response.state).toBe(state);
      expect(Object.keys(response).sort()).toEqual([...KEYS[state]].sort());
      expect(Object.keys(response.pastAwards!.rows[0]!).sort()).toEqual(["auctionId", "openedAt", "value", "winnerName"]);
      expect(subject.calls).not.toContain("entered");
      expect(subject.periodInputs).toEqual([]);
    }
  });

  test("이용권이 없는 계정이 묻지 않으면 예전처럼 상태 하나만 받는다", async () => {
    expect(toMyPanelNoticeResponse(await harness({ pass: false }).run())).toEqual({ state: "no-pass" });
    expect(await responseOf({ pass: false, include: { ...NO_PANEL_NOTICE_INCLUDES, myBusinesses: true } })).toEqual({ state: "no-pass" });
  });
});

describe("패널 공고 기록 — 이용권이 없는 계정의 공고 사실", () => {
  const withoutPass = { ...NO_PANEL_NOTICE_INCLUDES, withoutPass: true };

  test("물으면 공고와 지난 낙찰을 내고 이용권이 있는지 함께 말한다", async () => {
    const none = await foundOf({ ...BEFORE_CLOSE, pass: false, include: withoutPass });
    expect(none).toMatchObject({ state: "open", pass: "none", auction: { organizationLabel: "가온중학교" } });
    expect(none.pastAwards!.rows).toHaveLength(1);
    expect((await foundOf({ ...BEFORE_CLOSE, include: withoutPass })).pass).toBe("active");
  });

  const waitingWith = (eatbid: object): MyAuctionOutcomeRecord => ({
    state: "not-opened",
    rosterExpectedAt: null,
    beforeOpening: { rows: [{ registeredBusinessId: BUSINESS.registeredBusinessId, bid: amountOf("90.5000", "905000.00"), eatbid }] },
  }) as unknown as MyAuctionOutcomeRecord;

  // 값 use case는 마감 뒤 장부의 값을 이용권을 보지 않고 낸다. 이용권이 끝난 계정에는 이 use case가 막아야 한다.
  test("장부에 마감 전에 준 값이 남아 있어도 이용권이 끝난 계정에는 싣지 않고, 내가 넣은 값은 싣는다", async () => {
    const waiting = { now: "2026-11-05T04:30:00Z", include: withoutPass, outcome: waitingWith(givenValue) };
    expect(await responseOf({ ...waiting, pass: false })).toMatchObject({
      state: "waiting", pass: "none", bid: { amount: { amount: "905000.00" } }, eatbid: { state: "none", reason: "not-computed" },
    });
    expect(await responseOf(waiting)).toMatchObject({ state: "waiting", pass: "active", eatbid: { state: "value" } });

    const expired = harness({ pass: false, include: withoutPass, given: givenValue });
    expect(toMyPanelNoticeResponse(await expired.run())).toMatchObject({
      state: "opened", pass: "none", own: { result: "above-floor" }, eatbid: { state: "none", reason: "not-computed" },
    });
    expect(expired.calls).not.toContain("given");
    expect(await responseOf({ include: withoutPass, given: givenValue })).toMatchObject({ state: "opened", eatbid: { state: "value" } });
  });

  test("값이 없는 까닭은 이용권이 없어도 그대로 말한다", async () => {
    const excluded = waitingWith({ kind: "floor-rate-excluded" });
    expect(await responseOf({ now: "2026-11-05T04:30:00Z", pass: false, include: withoutPass, outcome: excluded }))
      .toMatchObject({ state: "waiting", eatbid: { state: "none", reason: "floor-rate-excluded" } });
  });

  test("개찰한 공고를 다시 계산한 값은 이용권이 없어도 싣는다", async () => {
    const replay = { state: "value", modelId: "v6", value: amountOf("90.0010", "900010.00"), won: true } as never;
    expect(await responseOf({ pass: false, include: withoutPass, replay })).toMatchObject({ state: "opened", pass: "none", eatbid: { state: "value", basis: "replay" } });
  });

  test("남의 사업장이면 무엇을 물었든 이용권도 공고도 보지 않고 거절한다", async () => {
    const { run, calls } = harness({ businesses: [], include: { ...EVERY, recentYear: false }, pass: false });
    await expect(run()).rejects.toBeInstanceOf(RegisteredBusinessForbidden);
    expect(calls).toEqual([]);
  });
});

describe("패널 공고 기록 — 넣은 내 사업장과 내가 받은 지난 낙찰", () => {
  const myBusinesses = { ...NO_PANEL_NOTICE_INCLUDES, myBusinesses: true };
  const first = linked(7801n);
  const second = linked(7802n);
  const unlinked = { ...linked(7803n), supplier: { kind: "unobserved" } } as unknown as ReturnType<typeof linked>;
  const businesses = [BUSINESS, first, second, unlinked];

  test("이 공고에 넣은 것을 확인한 사업장만 등록 순서로 내고 확인하지 못한 곳은 넣지 않는다", async () => {
    const response = await foundOf({ ...BEFORE_CLOSE, businesses, entered: [7803n, 7801n], include: myBusinesses });
    expect(response.enteredBusinessIds).toEqual(["7801", "7803"]);
    expect((await foundOf({ ...BEFORE_CLOSE, businesses, include: myBusinesses })).enteredBusinessIds).toEqual([]);
  });

  test("내 낙찰은 이름이 아니라 업체 id로 맞춘다", async () => {
    const rounds = [
      panelRound({ auctionAttemptId: 801n, openedAt: Temporal.Instant.from("2026-10-05T05:00:00Z"), winnerParty: { supplierPartyId: 7802n, label: "가나푸드" } }),
      panelRound({ auctionAttemptId: 802n, openedAt: Temporal.Instant.from("2026-09-05T05:00:00Z"), winnerParty: { supplierPartyId: 9999n, label: "가나푸드" } }),
      panelRound({ auctionAttemptId: 803n, openedAt: Temporal.Instant.from("2026-08-05T05:00:00Z"), winnerParty: null }),
    ];
    const response = await foundOf({ ...BEFORE_CLOSE, businesses, rounds, include: myBusinesses });
    expect(response.pastAwards!.rows.map((row) => [row.winnerName, row.wonBusinessId])).toEqual([["가나푸드", "7802"], ["가나푸드", null], [null, null]]);
  });
});

describe("패널 공고 기록 — 품목", () => {
  test("물으면 공고가 가진 품목 글자를 그대로 내고 관측하지 못했으면 null이다", async () => {
    const include = { ...NO_PANEL_NOTICE_INCLUDES, itemLabel: true };
    const classified = auction({ classification: { itemLabel: "육류" } } as never);
    expect((await foundOf({ ...BEFORE_CLOSE, auction: classified, include })).itemLabel).toBe("육류");
    expect((await foundOf({ ...BEFORE_CLOSE, include })).itemLabel).toBeNull();
  });
});

describe("패널 공고 기록 — 최근 1년 낙찰", () => {
  const recentYear = { ...NO_PANEL_NOTICE_INCLUDES, recentYear: true };

  test("숫자가 같은 기간을 고른 결과 화면의 응답과 같다", async () => {
    const response = await foundOf({ ...BEFORE_CLOSE, include: recentYear, periods: PERIODS });
    const result = toMyResultPeriodsResponse(PERIODS);
    expect(response.recentYear).toEqual({
      linked: true,
      total: result.total,
      months: result.months,
      meta: { asOf: result.meta.asOf, calculationVersion: result.meta.calculationVersion, roundSummaryBuildId: "601", replayBuildId: "5441" },
    });
  });

  test("견준 공고의 내 낙찰은 물은 요청에만 싣고, 그때만 세어 달라고 한다", async () => {
    const comparedWon = { total: 2, months: MONTHS.map(({ month }, index) => ({ month, won: index % 2 })) };
    const periods = { ...PERIODS, comparedWon };
    const asked = harness({ ...BEFORE_CLOSE, include: { ...recentYear, recentYearComparedWon: true }, periods });
    const response = myPanelNoticeV1ResponseSchema.parse(toMyPanelNoticeResponse(await asked.run())) as Found;
    expect(response.recentYear?.comparedWon).toEqual(comparedWon);
    expect(asked.periodInputs).toMatchObject([{ include: { comparedWon: true } }]);

    // 배포된 확장은 `recent-year`만 보낸다. 모르는 칸이 생기면 응답을 통째로 버린다.
    const old = harness({ ...BEFORE_CLOSE, include: recentYear, periods });
    expect((myPanelNoticeV1ResponseSchema.parse(toMyPanelNoticeResponse(await old.run())) as Found).recentYear).not.toHaveProperty("comparedWon");
    expect(old.periodInputs).toMatchObject([{ include: { comparedWon: false } }]);
  });

  test("이 사업장 하나를 이번 달까지 열두 달로 묻는다", async () => {
    const { run, periodInputs } = harness({ ...BEFORE_CLOSE, include: recentYear, periods: PERIODS });
    await run();
    expect(periodInputs).toMatchObject([{ businessIds: [BUSINESS.registeredBusinessId], range: { fromMonth: "2025-12", throughMonth: "2026-11" } }]);
  });

  test("원본 업체로 이어지지 않은 사업장의 0건을 낙찰 없음으로 말하지 않는다", async () => {
    const periods = { ...PERIODS, businesses: [{ ...PERIODS.businesses[0]!, linked: false }], replayBuild: null };
    const response = await foundOf({ ...BEFORE_CLOSE, include: recentYear, periods });
    expect(response.recentYear).toMatchObject({ linked: false, meta: { replayBuildId: null } });
  });

  test("공고를 찾지 못했으면 숫자도 싣지 않는다", async () => {
    expect(await responseOf({ closed: [], include: EVERY, periods: PERIODS })).toEqual({ state: "auction-not-found" });
  });
});
