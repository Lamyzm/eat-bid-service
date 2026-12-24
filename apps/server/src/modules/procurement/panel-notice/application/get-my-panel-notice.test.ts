import { describe, expect, test } from "bun:test";
import { baseRelativeBidRate, bidRate, canonicalDecimal, fixedClock, Temporal } from "@eatbid/domain";
import { Effect } from "effect";

import { linked } from "../../../../../fixtures/get-my-bid-board.fixture";
import { createUnitOfWork } from "../../../../platform/database/unit-of-work";
import { EffectRunner } from "../../../../platform/effect/effect-runner";
import { RegisteredBusinessForbidden } from "../../../account/application/account-repository";
import type { AuctionLedgerFactRecord } from "../../application/auction-ledger-reader";
import type { LedgerReplay } from "../../application/auction-ledger-replay";
import type { LedgerValue } from "../../application/auction-ledger-row";
import type { MyAuctionOutcomeRecord } from "../../application/auction-outcome";
import type { AuctionRecord } from "../../application/auction-reader";
import type { AuctionRosterView } from "../../application/get-auction-roster";
import { ProcurementDependencyUnavailable } from "../../application/failures";
import type { OpenAuctionRecord } from "../../application/open-auction-reader";
import { FLOOR_90, MILLION, panelRound, rosterOf, rosterRow, won } from "../testing/panel-round.fixture";
import { toMyPanelNoticeResponse } from "../presentation/http/panel-notice.presenter";
import { myPanelNoticeV1ResponseSchema } from "@eatbid/contracts";
import { GetMyPanelNotice } from "./get-my-panel-notice";
import type { BeforeOpening } from "./panel-notice-record";

const BID_NO = "E261104-000900-0";
const OPENED_AT = Temporal.Instant.from("2026-11-05T05:00:00Z");
const PARTY = 7702n;
const BUSINESS = linked(PARTY);
const amountOf = (rate: string, amount: string): LedgerValue => ({ rate: baseRelativeBidRate(canonicalDecimal(rate, 4)), amount: won(amount) });

const auction = (overrides: Partial<AuctionRecord> = {}): AuctionRecord => ({
  auctionId: "900",
  title: "농산물 구매",
  baseAmount: MILLION,
  deadlineAt: Temporal.Instant.from("2026-11-05T04:00:00Z"),
  openedAt: OPENED_AT,
  organization: { organizationId: 41n, name: "가온중학교", type: "school" },
  terms: { floorRate: FLOOR_90, awardMethod: null },
  ...overrides,
}) as unknown as AuctionRecord;

const opened = (overrides: object = {}, row: object = {}): MyAuctionOutcomeRecord => ({
  state: "opened",
  outcome: { state: "awarded", winning: amountOf("90.0020", "900020.00") },
  floor: amountOf("90.0000", "900000.00"),
  bidderCount: 4,
  rows: [{ registeredBusinessId: BUSINESS.registeredBusinessId, result: "above-floor", bid: amountOf("90.5000", "905000.00"), ...row }],
  ...overrides,
}) as unknown as MyAuctionOutcomeRecord;

const viewOf = (own: ReturnType<typeof rosterRow>): AuctionRosterView => {
  const { rows, belowFloor } = rosterOf([
    rosterRow(7701n, "900020.00", "90.002", "라마식품"),
    rosterRow(7703n, "901000.00", "90.100", "마바식품"),
    own,
    rosterRow(7704n, "899000.00", "89.900", "사아유통"),
  ]);
  return { roster: { rows }, draw: { state: "not-observed", plannedAmount: MILLION, floor: null, belowFloor } } as unknown as AuctionRosterView;
};
const roster = viewOf(rosterRow(PARTY, "905000.00", "90.500", "가나푸드"));
const belowRoster = viewOf(rosterRow(PARTY, "895000.00", "89.500", "가나푸드"));

const givenValue = { kind: "value", modelId: "v6", basis: "served-before-close", position: { baseRelativeRate: baseRelativeBidRate(canonicalDecimal("90.0010", 4)), amount: won("900010.00") } };

function harness(options: {
  readonly now?: string;
  readonly auction?: AuctionRecord;
  readonly open?: boolean;
  readonly closed?: readonly bigint[];
  readonly pass?: boolean;
  readonly outcome?: MyAuctionOutcomeRecord;
  readonly roster?: AuctionRosterView;
  readonly rounds?: readonly AuctionLedgerFactRecord[];
  readonly replay?: LedgerReplay;
  readonly given?: object;
  readonly businesses?: readonly ReturnType<typeof linked>[];
  readonly failLedger?: boolean;
} = {}) {
  const calls: string[] = [];
  const windows: { openedFrom: string; openedBefore: string }[] = [];
  const outcomeInputs: object[] = [];
  const called = <Value>(name: string, value: Value): Value => { calls.push(name); return value; };
  const subject = new GetMyPanelNotice({
    snapshot: createUnitOfWork({ transaction: (work) => work({} as never) }),
    businesses: { find: async () => { throw new Error("쓰지 않는다"); }, list: async () => options.businesses ?? [BUSINESS] },
    access: { holdsPass: async () => called("pass", options.pass ?? true) },
    openAuctions: {
      listOpen: async () => called("open", {
        kind: "page" as const,
        page: {
          auctions: options.open === true ? [{ auctionAttemptId: 900n, displayBidNo: BID_NO } as unknown as OpenAuctionRecord] : [],
          nextCursor: null, sampleCount: 0, eligibilityMatchedCount: 0, eligibilityUnobservedCount: 0, snapshotLineage: null, orgSummaryLineage: null,
        },
      }),
    },
    closedNotices: { findByBidNo: async () => called("closed", options.closed ?? [900n]) },
    auctions: { findById: async () => options.auction ?? auction() } as never,
    ledger: {
      roundSummaryBasis: async () => ({ buildId: 601n, publicationsAfterBuild: 0, resultsThrough: null }),
      findByOrganization: async (_handle, input) => {
        if (options.failLedger === true) throw new Error("offline");
        windows.push({ openedFrom: input.openedFrom.toString(), openedBefore: input.openedBefore.toString() });
        return options.rounds ?? [panelRound(), panelRound({ auctionAttemptId: 800n, openedAt: Temporal.Instant.from("2026-09-05T05:00:00Z") })];
      },
    },
    outcome: {
      execute: (input) => {
        outcomeInputs.push({ businessIds: input.businessIds, withBeforeOpening: input.withBeforeOpening });
        return Effect.succeed(called("outcome", options.outcome ?? opened()));
      },
    },
    roster: { execute: () => Effect.succeed(called("roster", options.roster ?? roster)) },
    replay: {
      execute: () => Effect.succeed(called("replay", {
        replayBuild: { buildId: 5441n },
        values: [{ auctionAttemptId: 900n, replay: options.replay ?? { state: "none", reason: "not-computed" } }],
      } as never)),
    },
    given: { decide: async () => called("given", { rows: [{ eatbid: options.given ?? givenValue }] } as unknown as BeforeOpening) },
    clock: fixedClock(Temporal.Instant.from(options.now ?? "2026-11-05T06:00:00Z")),
  });
  const run = () => new EffectRunner().run(subject.execute({ workspaceId: 4n, registeredBusinessId: BUSINESS.registeredBusinessId, bidNo: BID_NO }));
  return { run, calls, windows, outcomeInputs };
}

async function openedRecord(options: Parameters<typeof harness>[0] = {}) {
  const record = await harness(options).run();
  if (record.state !== "opened") throw new Error(`개찰 결과여야 한다: ${record.state}`);
  // 어느 갈래의 record든 공개 계약을 지나야 한다.
  myPanelNoticeV1ResponseSchema.parse(toMyPanelNoticeResponse(record));
  return record;
}

describe("패널 공고 기록 — 권한과 공고 찾기", () => {
  test("이 계정의 사업장이 아니면 이용권도 공고도 보지 않고 거절한다", async () => {
    const { run, calls } = harness({ businesses: [] });
    await expect(run()).rejects.toBeInstanceOf(RegisteredBusinessForbidden);
    expect(calls).toEqual([]);
  });

  test("이용권이 없으면 공고를 찾지 않고 그 상태만 낸다", async () => {
    const { run, calls } = harness({ pass: false });
    expect(await run()).toEqual({ state: "no-pass" });
    expect(calls).toEqual(["pass"]);
  });

  test("열린 공고에 없으면 이 사업장이 닿은 마감 공고에서 찾고, 없거나 둘 이상이면 고르지 않는다", async () => {
    expect(await harness({ closed: [] }).run()).toEqual({ state: "auction-not-found" });
    expect(await harness({ closed: [900n, 901n] }).run()).toEqual({ state: "auction-not-found" });
    const open = harness({ open: true, now: "2026-11-05T03:00:00Z" });
    expect((await open.run()).state).toBe("open");
    expect(open.calls).toEqual(["pass", "open"]);
  });

  test("열린 공고 목록이 고르지 못한 번호는 이 사업장이 닿은 공고가 하나여도 마감 전이면 열린 공고라 하지 않는다", async () => {
    expect(await harness({ now: "2026-11-05T03:00:00Z" }).run()).toEqual({ state: "auction-not-found" });
  });

  test("취소된 공고는 마감 전이든 뒤든 취소로 내고 결과를 묻지 않는다", async () => {
    for (const now of ["2026-11-05T03:00:00Z", "2026-11-05T06:00:00Z"]) {
      const { run, calls } = harness({ now, auction: auction({ status: "공고취소" }) });
      const record = await run();
      expect(record.state).toBe("cancelled");
      expect(calls).not.toContain("outcome");
      expect(myPanelNoticeV1ResponseSchema.parse(toMyPanelNoticeResponse(record)).state).toBe("cancelled");
    }
  });

  test("마감 시각을 모르는 공고는 개찰 시각으로 끝났는지 가리고, 화면 장부에 남기는 값 고르기는 부르지 않는다", async () => {
    const unknownClose = auction({ deadlineAt: null });
    expect((await harness({ open: true, now: "2026-11-05T04:59:59Z", auction: unknownClose }).run()).state).toBe("open");
    const { run, calls, outcomeInputs } = harness({ auction: unknownClose });
    expect(await run()).toMatchObject({ state: "opened", eatbid: { state: "none", reason: "not-computed" } });
    expect(calls).not.toContain("given");
    expect(outcomeInputs).toEqual([{ businessIds: [BUSINESS.registeredBusinessId], withBeforeOpening: false }]);
  });

  test("지난 낙찰은 명단이 공개된 회차까지만 묻고, 하한율이나 기관을 모르면 비운다", async () => {
    const { run, windows } = harness({ open: true, now: "2026-11-05T03:59:59Z" });
    const record = await run();
    expect(record).toMatchObject({ state: "open", roundSummaryBuildId: 601n, pastAwards: { rows: [{ auctionAttemptId: 800n, winnerName: "라마식품" }] } });
    expect(windows).toEqual([{ openedFrom: "2024-11-30T15:00:00Z", openedBefore: "2026-11-05T03:39:59Z" }]);
    const now = "2026-11-05T03:00:00Z";
    expect(await harness({ now, open: true, auction: auction({ terms: null }) }).run()).toMatchObject({ pastAwards: null });
    expect(await harness({ now, open: true, auction: auction({ organization: null }) }).run()).toMatchObject({ pastAwards: null });
  });

  test("회차 장부를 못 읽으면 빈 기록이 아니라 장애로 알린다", async () => {
    await expect(harness({ failLedger: true }).run()).rejects.toBeInstanceOf(ProcurementDependencyUnavailable);
  });
});

describe("패널 공고 기록 — 마감 뒤", () => {
  test("명단 공개 전에는 넣은 값과 마감 전에 준 값만 싣고 명단을 읽지 않는다", async () => {
    const { run, calls } = harness({
      outcome: {
        state: "roster-pending",
        rosterExpectedAt: Temporal.Instant.from("2026-11-05T05:20:00Z"),
        beforeOpening: { rows: [{ registeredBusinessId: BUSINESS.registeredBusinessId, bid: amountOf("90.5000", "905000.00"), eatbid: givenValue }] },
      } as unknown as MyAuctionOutcomeRecord,
    });
    const record = await run();
    expect(record).toMatchObject({ state: "waiting", bid: { amount: { amount: "905000.00" } }, eatbid: { state: "value", modelId: "v6" } });
    expect(calls).not.toContain("roster");
    expect(myPanelNoticeV1ResponseSchema.parse(toMyPanelNoticeResponse(record))).toMatchObject({ rosterExpectedAt: "2026-11-05T05:20:00Z" });
  });

  test("개찰 뒤에는 등수, 낙찰 업체, 다음 업체, 하한미달 수와 다시 계산한 값의 판정을 싣는다", async () => {
    const record = await openedRecord({
      replay: { state: "value", modelId: "k2", value: amountOf("90.0015", "900015.00"), won: true } as unknown as LedgerReplay,
    });
    expect(record).toMatchObject({
      bidderCount: 4, belowFloorCount: 1, replayBuildId: 5441n,
      own: { result: "above-floor", place: 3, belowFloor: false },
      winner: { name: "라마식품", value: { rate: "90.0020" } },
      runnerUp: { name: "마바식품", value: { rate: "90.1000" } },
      eatbid: { modelId: "k2", basis: "replay", verdict: "won" },
    });
  });

  test("다시 계산한 값이 하한 금액보다 낮으면 하한미달로 낸다", async () => {
    const record = await openedRecord({
      replay: { state: "value", modelId: "k2", value: amountOf("89.9000", "899000.00"), won: false } as unknown as LedgerReplay,
    });
    expect(record.eatbid).toMatchObject({ verdict: "below-floor" });
  });

  test("명단이 다른 판이면 다시 계산한 값의 하한미달을 회차 요약의 하한으로 가리고, 그것도 모르면 판정을 비운다", async () => {
    const replay = { state: "value", modelId: "k2", value: amountOf("89.9000", "899000.00"), won: false } as unknown as LedgerReplay;
    const outcome = opened({ bidderCount: 5 });
    expect((await openedRecord({ replay, outcome })).eatbid).toMatchObject({ verdict: "below-floor" });
    expect((await openedRecord({ replay, outcome, rounds: [panelRound({ plannedAmount: null })] })).eatbid).toMatchObject({ verdict: null });
    expect((await openedRecord({ replay, outcome, rounds: [] })).eatbid).toMatchObject({ verdict: null });
  });

  test("다시 계산한 값이 아직 없으면 마감 전에 준 값이나 마감 시각에 고른 값을 실제 명단에 대본다", async () => {
    expect((await openedRecord()).eatbid).toMatchObject({ modelId: "v6", basis: "served-before-close", verdict: "won" });
    expect((await openedRecord({ given: { ...givenValue, basis: "at-close" } })).eatbid).toMatchObject({ basis: "at-close" });
    expect((await openedRecord({ given: { kind: "not-offered" } })).eatbid).toEqual({ state: "none", reason: "not-offered" });
  });

  test("88% 공고에는 eatbid 값을 묻지 않는다", async () => {
    const { run, calls } = harness({ auction: auction({ terms: { floorRate: bidRate(canonicalDecimal("88.000", 3)), awardMethod: null } }) });
    expect(await run()).toMatchObject({ state: "opened", eatbid: { state: "none", reason: "floor-rate-excluded" } });
    expect(calls).not.toContain("replay");
    expect(calls).not.toContain("given");
  });

  test("하한미달이면 등수를 내지 않고, 넣은 기록이 없으면 내 결과를 비운다", async () => {
    const below = await openedRecord({ roster: belowRoster, outcome: opened({}, { result: "below-floor", bid: amountOf("89.5000", "895000.00") }) });
    expect(below.own).toMatchObject({ place: null, belowFloor: true });
    expect((await openedRecord({ outcome: opened({}, { result: "not-bid", bid: null }) })).own).toBeNull();
  });

  test("넣은 것은 알지만 값을 읽지 못한 공고를 안 넣은 공고로 내지 않는다", async () => {
    // 확장이 금액을 봤지만 명단에 이 업체 줄이 없는 공고다.
    expect((await openedRecord({ outcome: opened({}, { result: "unknown", bid: null }) })).own).toMatchObject({ result: "unknown", value: null });
    // 단가로 적혀 기초금액 대비 %로 옮길 수 없는 공고를 이 업체가 낙찰받았다.
    const unit = await openedRecord({ outcome: opened({ outcome: { state: "awarded", winning: null }, floor: null }, { result: "won", bid: null }) });
    expect(unit).toMatchObject({ own: { result: "won", value: null }, winner: { name: "라마식품", value: null } });
  });

  test("명단이 결과와 다른 판이면 등수·하한미달 수·다음 업체·판정을 비우고 결과는 남긴다", async () => {
    const record = await openedRecord({ outcome: opened({ bidderCount: 5 }) });
    expect(record).toMatchObject({ belowFloorCount: null, own: { place: null }, runnerUp: null, eatbid: { verdict: null }, winner: { name: "라마식품" } });
  });

  test("유찰이면 낙찰 업체와 다음 업체가 없고, 내 줄이 하한미달인 것은 그대로 낸다", async () => {
    const record = await openedRecord({
      roster: belowRoster,
      outcome: opened({ outcome: { state: "failed" } }, { result: "failed", bid: amountOf("89.5000", "895000.00") }), rounds: [panelRound({ validSupplierCount: 1 })],
    });
    expect(record).toMatchObject({ outcome: "failed", winner: null, runnerUp: null, own: { result: "failed", belowFloor: true, place: null } });
  });
});
