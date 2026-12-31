/** @module 책임: 패널 공고 기록 use case 시험이 함께 쓰는 공고·결과·명단과 가짜 port 묶음을 소유한다. 업체와 학교는 지어낸 이름이다. */
import { baseRelativeBidRate, canonicalDecimal, fixedClock, Temporal } from "@eatbid/domain";
import { Effect } from "effect";

import { linked } from "../../../../../fixtures/get-my-bid-board.fixture";
import { createUnitOfWork } from "../../../../platform/database/unit-of-work";
import { EffectRunner } from "../../../../platform/effect/effect-runner";
import type { AuctionLedgerFactRecord } from "../../application/auction-ledger-reader";
import type { LedgerReplay } from "../../application/auction-ledger-replay";
import type { LedgerValue } from "../../application/auction-ledger-row";
import type { MyAuctionOutcomeRecord } from "../../application/auction-outcome";
import type { AuctionRecord } from "../../application/auction-reader";
import type { AuctionRosterView } from "../../application/get-auction-roster";
import type { MyResultPeriodsRecord } from "../../application/get-my-result-periods";
import type { OpenAuctionRecord } from "../../application/open-auction-reader";
import { GetMyPanelNotice } from "../application/get-my-panel-notice";
import type { PanelNoticeIncludes } from "../application/panel-notice-extras";
import type { BeforeOpening } from "../application/panel-notice-record";
import { FLOOR_90, MILLION, panelRound, rosterOf, rosterRow, won } from "./panel-round.fixture";

export const BID_NO = "E261104-000900-0";
export const OPENED_AT = Temporal.Instant.from("2026-11-05T05:00:00Z");
export const PARTY = 7702n;
export const BUSINESS = linked(PARTY);
export const amountOf = (rate: string, amount: string): LedgerValue => ({ rate: baseRelativeBidRate(canonicalDecimal(rate, 4)), amount: won(amount) });

export const auction = (overrides: Partial<AuctionRecord> = {}): AuctionRecord => ({
  auctionId: "900",
  title: "농산물 구매",
  baseAmount: MILLION,
  deadlineAt: Temporal.Instant.from("2026-11-05T04:00:00Z"),
  openedAt: OPENED_AT,
  organization: { organizationId: 41n, name: "가온중학교", type: "school" },
  terms: { floorRate: FLOOR_90, awardMethod: null },
  ...overrides,
}) as unknown as AuctionRecord;

export const opened = (overrides: object = {}, row: object = {}): MyAuctionOutcomeRecord => ({
  state: "opened",
  outcome: { state: "awarded", winning: amountOf("90.0020", "900020.00") },
  floor: amountOf("90.0000", "900000.00"),
  bidderCount: 4,
  rows: [{ registeredBusinessId: BUSINESS.registeredBusinessId, result: "above-floor", bid: amountOf("90.5000", "905000.00"), ...row }],
  ...overrides,
}) as unknown as MyAuctionOutcomeRecord;

export const viewOf = (own: ReturnType<typeof rosterRow>): AuctionRosterView => {
  const { rows, belowFloor } = rosterOf([
    rosterRow(7701n, "900020.00", "90.002", "라마식품"),
    rosterRow(7703n, "901000.00", "90.100", "마바식품"),
    own,
    rosterRow(7704n, "899000.00", "89.900", "사아유통"),
  ]);
  return { roster: { rows }, draw: { state: "not-observed", plannedAmount: MILLION, floor: null, belowFloor } } as unknown as AuctionRosterView;
};
export const roster = viewOf(rosterRow(PARTY, "905000.00", "90.500", "가나푸드"));
export const belowRoster = viewOf(rosterRow(PARTY, "895000.00", "89.500", "가나푸드"));

export const givenValue = { kind: "value", modelId: "v6", basis: "served-before-close", position: { baseRelativeRate: baseRelativeBidRate(canonicalDecimal("90.0010", 4)), amount: won("900010.00") } };

export function harness(options: {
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
  /** 계정의 다른 사업장이 마감 전에 받은 값이다. 물은 사업장 순서대로다. */
  readonly siblingsGiven?: readonly object[];
  readonly splitsValues?: boolean;
  /** 재생 성적의 값이 나눈 값이면 그 규칙의 판이다. */
  readonly splitRule?: string | undefined;
  readonly businesses?: readonly ReturnType<typeof linked>[];
  readonly failLedger?: boolean;
  readonly include?: PanelNoticeIncludes;
  /** 확장이 이 공고에 넣은 금액을 본 사업장이다. */
  readonly entered?: readonly bigint[];
  /** 결과 화면의 기간 집계가 내는 record다. 주지 않으면 물었을 때 실패한다. */
  readonly periods?: MyResultPeriodsRecord;
} = {}) {
  const calls: string[] = [];
  const windows: { openedFrom: string; openedBefore: string }[] = [];
  const outcomeInputs: object[] = [];
  const givenTo: (bigint | null)[][] = [];
  const periodInputs: object[] = [];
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
        splitRule: options.splitRule ?? null,
        values: [{ auctionAttemptId: 900n, replay: options.replay ?? { state: "none", reason: "not-computed" } }],
      } as never)),
    },
    given: {
      decide: async ({ businesses }) => {
        givenTo.push(businesses.map((business) => business.supplierPartyId));
        const cells = [options.given ?? givenValue, ...options.siblingsGiven ?? []];
        return called("given", {
          rows: businesses.map(({ registeredBusinessId }, index) => ({ registeredBusinessId, eatbid: cells[index] })),
        } as unknown as BeforeOpening);
      },
    },
    splitsValues: options.splitsValues ?? false,
    entered: { submittedAmounts: async () => called("entered", new Map((options.entered ?? []).map((id) => [id, MILLION]))) },
    periods: {
      execute: (input) => {
        periodInputs.push({ businessIds: input.businessIds, range: input.range });
        if (options.periods === undefined) throw new Error("묻지 않은 요청은 최근 1년을 읽지 않는다");
        return Effect.succeed(called("periods", options.periods));
      },
    },
    clock: fixedClock(Temporal.Instant.from(options.now ?? "2026-11-05T06:00:00Z")),
  });
  const run = () => new EffectRunner().run(subject.execute({
    workspaceId: 4n,
    registeredBusinessId: BUSINESS.registeredBusinessId,
    bidNo: BID_NO,
    ...(options.include === undefined ? {} : { include: options.include }),
  }));
  return { run, calls, windows, outcomeInputs, givenTo, periodInputs };
}
