/**
 * @module 책임: 확장 사이드 패널이 보는 공고 하나를 이 사업장의 눈으로 읽는 use case — 소유 판정, 이용권 문, 마감 공고까지 찾는 순서, 공고가 어디까지
 * 왔는지에 따라 실을 사실 — 를 소유한다(#1389).
 *
 * 결과·명단·다시 계산한 값은 사이트가 쓰는 use case에 그대로 묻는다. 여기서 따로 세면 같은 공고가 사이트와 패널에서 다르게 보인다(#307).
 */
import { Temporal, type Clock } from "@eatbid/domain";
import { Effect } from "effect";

import type { UnitOfWork } from "../../../../platform/database/unit-of-work";
import { RegisteredBusinessForbidden } from "../../../account/application/account-repository";
import type { RegisteredBusinessReader } from "../../../account/application/registered-business-reader";
import type { CheckAuctionAmountAccess } from "../../../entitlement/application/auction-amount-access";
import type { AuctionLedgerFactRecord, AuctionLedgerReader } from "../../application/auction-ledger-reader";
import { belowFloorAmount, roundOutcomeOf, roundWinnerOf } from "../../application/auction-ledger-row";
import type { GetMyAuctionOutcome, MyAuctionOutcomeRecord } from "../../application/auction-outcome";
import type { AuctionReader, AuctionRecord } from "../../application/auction-reader";
import type { AuctionRosterIntegrityError } from "../../application/auction-roster-reader";
import { ProcurementDependencyUnavailable } from "../../application/failures";
import { AuctionNotFound } from "../../application/find-auction";
import { ledgerOpenedRange, organizationLedgerWindow } from "../../application/get-auction-ledger";
import type { AuctionRosterView, GetAuctionRoster } from "../../application/get-auction-roster";
import { selectMyLedgerBusinesses, type MyLedgerBusiness } from "../../application/my-auction-ledger";
import type { GetMyAuctionReplayValues } from "../../application/my-auction-replay-values";
import { findOpenAuctionByBidNo } from "../../application/open-auction-by-bid-number";
import type { OpenAuctionReader } from "../../application/open-auction-reader";
import { auctionId } from "../../domain/auction-id";
import { LEARNED_PICK_FLOOR_RATE } from "../../domain/learned-pick-table";
import { latestPublishedOpening } from "../../shared/roster-publication/application/roster-publication";
import type { ClosedNoticeReader } from "./closed-notice-reader";
import { belowFloorCountOf, ownBelowFloor, placeOf, runnerUpOf, verdictOf, type OpenedRoster } from "./opened-roster";
import type {
  BeforeOpening,
  GivenEatbid,
  MyPanelNoticeRecord,
  OpenedOutcome,
  OpenedPanelNotice,
  PanelNoticeBase,
  PanelNoticeEatbid,
  PanelNoticeReplayedEatbid,
} from "./panel-notice-record";
import { pastAwardsOf } from "./past-awards";

/** 지난 낙찰을 고르는 기간·순서, 등수·하한미달 셈, eatbid 값 판정 가운데 하나라도 바꾸면 올린다(AGENTS 7). */
export const PANEL_NOTICE_CALCULATION_VERSION = "panel-notice-1";
/** 지난 낙찰을 찾는 개찰 달 수다. 방학이 끼거나 88% 공고가 드문 학교에서도 몇 건은 나오도록 학교 화면의 긴 기간을 쓴다. */
const PAST_AWARD_MONTHS = 24;
/** 회차 요약과 같은 취소 표지다. 열린 공고 목록은 이 공고를 이미 뺀다. */
const CANCELLED_STATUS_NAME = "공고취소";
/** 마감 공고를 찾아 거슬러 가는 길이다. 사장님이 eaT에서 다시 여는 공고는 대개 최근 것이라 한 해만 본다. */
const CLOSED_NOTICE_LOOKBACK = Temporal.Duration.from({ hours: 24 * 365 });

/** 마감 전에 준 값을 읽는 port다. 공고 상세 개찰 전 칸과 같은 구현을 받는다. 마감된 공고에만 물으므로 화면 장부에 쓰지 않는다. */
export interface GivenValueReader {
  decide(input: {
    readonly workspaceId: bigint;
    readonly auction: AuctionRecord;
    readonly asOf: Temporal.Instant;
    readonly businesses: readonly MyLedgerBusiness[];
  }): Promise<BeforeOpening>;
}

export interface GetMyPanelNoticeInput {
  readonly workspaceId: bigint;
  readonly registeredBusinessId: bigint;
  /** eaT 화면에서 읽은 공고번호-차수다. 계약 schema가 꼴을 이미 확인했다. */
  readonly bidNo: string;
}

export type GetMyPanelNoticeFailure = RegisteredBusinessForbidden | ProcurementDependencyUnavailable | AuctionRosterIntegrityError;

interface NoticeRead {
  readonly input: GetMyPanelNoticeInput;
  readonly business: MyLedgerBusiness;
  readonly base: PanelNoticeBase;
  /** 열린 공고 목록에서 찾았는가다. 거짓이면 이 사업장이 닿은 마감 공고에서 찾았다. */
  readonly listedOpen: boolean;
  /** 이 공고의 회차 사실이다. 개찰 전이거나 회차 요약에 아직 없으면 undefined다. */
  readonly round: AuctionLedgerFactRecord | undefined;
}

export class GetMyPanelNotice {
  constructor(private readonly ports: {
    readonly snapshot: UnitOfWork;
    readonly businesses: RegisteredBusinessReader;
    readonly access: Pick<CheckAuctionAmountAccess, "holdsPass">;
    readonly openAuctions: OpenAuctionReader;
    readonly closedNotices: ClosedNoticeReader;
    readonly auctions: AuctionReader;
    readonly ledger: Pick<AuctionLedgerReader, "findByOrganization" | "roundSummaryBasis">;
    readonly outcome: Pick<GetMyAuctionOutcome, "execute">;
    readonly roster: Pick<GetAuctionRoster, "execute">;
    readonly replay: Pick<GetMyAuctionReplayValues, "execute">;
    readonly given: GivenValueReader;
    readonly clock: Clock;
  }) {}

  execute(input: GetMyPanelNoticeInput): Effect.Effect<MyPanelNoticeRecord, GetMyPanelNoticeFailure> {
    const { ports } = this;
    const self = this;
    return Effect.gen(function* () {
      const asOf = ports.clock.now();
      const read = yield* fromPromise(() => self.readNotice(input, asOf));
      if ("state" in read) return read;
      const { base } = read;
      if (base.auction.status === CANCELLED_STATUS_NAME) return { state: "cancelled" as const, ...base };
      if (!closed(base.auction, asOf)) {
        // 열린 공고 목록이 고르지 못한 번호다(둘 이상이거나 아직 목록에 없음). 하나를 골라 열린 공고라 하면 값 조회와 다른 공고를 말한다(AGENTS 3).
        return read.listedOpen ? { state: "open" as const, ...base } : { state: "auction-not-found" as const };
      }
      const outcome = yield* ports.outcome.execute({
        workspaceId: input.workspaceId,
        auctionAttemptId: BigInt(base.auction.auctionId),
        businessIds: [input.registeredBusinessId],
        withBeforeOpening: canReadGiven(base.auction),
      });
      if (outcome.state !== "opened") return waitingOf(read, outcome);
      const roster = yield* ports.roster.execute({ auctionId: base.auction.auctionId, revisionId: null, includeDraw: true });
      return { state: "opened" as const, ...base, ...(yield* self.openedOf(read, outcome, roster)) };
    }).pipe(Effect.catch((failure): Effect.Effect<MyPanelNoticeRecord, GetMyPanelNoticeFailure> =>
      failure instanceof AuctionNotFound ? Effect.succeed({ state: "auction-not-found" }) : Effect.fail(failure)));
  }

  /** 순서가 권한 경계다. 등록 소유를 먼저, 이용권을 그다음에 보고, 공고가 있는지는 둘을 지난 뒤에만 답한다. */
  private async readNotice(
    input: GetMyPanelNoticeInput,
    asOf: Temporal.Instant,
  ): Promise<NoticeRead | Extract<MyPanelNoticeRecord, { state: "no-pass" | "auction-not-found" }>> {
    const { ports } = this;
    const [business] = await ports.snapshot.run((handle) =>
      selectMyLedgerBusinesses(ports.businesses, handle, input.workspaceId, [input.registeredBusinessId]));
    if (business === undefined) throw new RegisteredBusinessForbidden();
    if (!await ports.access.holdsPass(input.workspaceId)) return { state: "no-pass" };
    const located = await this.locate(input, business, asOf);
    const auction = located === null ? null : await ports.auctions.findById(auctionId(located.auctionAttemptId));
    if (located === null || auction === null) return { state: "auction-not-found" };
    return { input, business, listedOpen: located.listedOpen, ...await this.roundsOf(auction, asOf) };
  }

  private async locate(input: GetMyPanelNoticeInput, business: MyLedgerBusiness, asOf: Temporal.Instant) {
    const open = await findOpenAuctionByBidNo(this.ports.openAuctions, asOf, input.bidNo);
    if (open !== null) return { auctionAttemptId: open.auctionAttemptId, listedOpen: true };
    const found = await this.ports.snapshot.run((handle) => this.ports.closedNotices.findByBidNo(handle, {
      workspaceId: input.workspaceId,
      registeredBusinessId: business.registeredBusinessId,
      supplierPartyId: business.supplierPartyId,
      bidNo: input.bidNo,
      since: asOf.subtract(CLOSED_NOTICE_LOOKBACK),
    }));
    return found.length === 1 ? { auctionAttemptId: found[0]!, listedOpen: false } : null;
  }

  /** 이 기관의 회차를 한 번 읽어 지난 낙찰과 이 공고의 회차 사실을 함께 얻는다. 명단 공개 전 회차는 창의 끝이 잘라 낸다. */
  private async roundsOf(auction: AuctionRecord, asOf: Temporal.Instant): Promise<Pick<NoticeRead, "base" | "round">> {
    const auctionAttemptId = BigInt(auction.auctionId);
    const floorRate = auction.terms?.floorRate ?? null;
    const organizationId = auction.organization?.organizationId ?? null;
    if (organizationId === null) return { base: { asOf, auction, pastAwards: null, roundSummaryBuildId: null }, round: undefined };
    const window = {
      openedFrom: ledgerOpenedRange(organizationLedgerWindow(PAST_AWARD_MONTHS, asOf), asOf).openedFrom,
      openedBefore: latestPublishedOpening(asOf),
    };
    const { buildId, rounds } = await this.ports.snapshot.run(async (handle) => ({
      buildId: (await this.ports.ledger.roundSummaryBasis(handle))?.buildId ?? null,
      rounds: await this.ports.ledger.findByOrganization(handle, {
        ...window, organizationId, supplierPartyIds: [ROUND_PROBE_PARTY], withWinner: true,
      }),
    }));
    return {
      base: {
        asOf,
        auction,
        pastAwards: floorRate === null ? null : { ...window, rows: pastAwardsOf(rounds, { auctionAttemptId, floorRate }) },
        roundSummaryBuildId: buildId,
      },
      round: rounds.find((entry) => entry.auctionAttemptId === auctionAttemptId),
    };
  }

  private openedOf(read: NoticeRead, outcome: OpenedOutcome, view: AuctionRosterView) {
    const { input, business, base, round } = read;
    const roster = openedRosterOf(view, base.auction, outcome.bidderCount);
    const self = this;
    return Effect.gen(function* () {
      const { eatbid, replayBuildId } = yield* self.replayedOf(read, roster);
      const row = outcome.rows.find((entry) => entry.registeredBusinessId === input.registeredBusinessId);
      const winner = round === undefined ? null : roundWinnerOf(round, roundOutcomeOf(round)) ?? null;
      const winning = outcome.outcome.state === "awarded" ? outcome.outcome.winning : null;
      const opened: OpenedPanelNotice = {
        outcome: outcome.outcome.state,
        floor: outcome.floor,
        bidderCount: outcome.bidderCount,
        belowFloorCount: roster === null ? null : belowFloorCountOf(roster),
        own: row === undefined ? null : ownOf(row, roster, business.supplierPartyId),
        winner: outcome.outcome.state === "awarded" ? { name: winner?.label ?? null, value: winning } : null,
        runnerUp: roster === null || winner === null ? null : runnerUpOf(roster, winner.supplierPartyId),
        eatbid,
        replayBuildId,
      };
      return opened;
    });
  }

  /**
   * 결과 화면과 같은 다시 계산한 값을 먼저 쓴다. 재생 성적은 하루 몇 번 만들어져 방금 개찰한 공고에는 아직 없다. 그때는 마감 전에 준 값을 실제 명단에
   * 대본다.
   */
  private replayedOf(read: NoticeRead, roster: OpenedRoster | null) {
    const { input, business, base, round } = read;
    const { ports } = this;
    const auctionAttemptId = BigInt(base.auction.auctionId);
    const floorRate = base.auction.terms?.floorRate ?? null;
    return Effect.gen(function* () {
      if (floorRate !== null && floorRate !== LEARNED_PICK_FLOOR_RATE) {
        return { eatbid: { state: "none", reason: "floor-rate-excluded" } as const, replayBuildId: null };
      }
      const replayed = yield* ports.replay.execute({
        workspaceId: input.workspaceId,
        query: { registeredBusinessId: input.registeredBusinessId, auctionAttemptIds: [auctionAttemptId] },
      });
      const replayBuildId = replayed.replayBuild?.buildId ?? null;
      const replay = replayed.values[0]?.replay;
      if (replay?.state === "value") {
        // 명단이 다른 개정본이면 결과와 같은 회차 요약의 하한으로 가린다. 그것도 모르면 진 값인지 하한미달인지 말하지 않는다.
        const facts = roster?.floorFacts ?? round;
        const below = facts === undefined ? null : belowFloorAmount(replay.value.amount, facts);
        const eatbid: PanelNoticeReplayedEatbid = {
          state: "value", modelId: replay.modelId, value: replay.value, basis: "replay",
          verdict: replay.won ? "won" : below === null ? null : below ? "below-floor" : "lost",
        };
        return { eatbid, replayBuildId };
      }
      if (!canReadGiven(base.auction)) return { eatbid: { state: "none", reason: "not-computed" } as const, replayBuildId };
      const given = yield* fromPromise(() => ports.given.decide({
        workspaceId: input.workspaceId, auction: base.auction, asOf: base.asOf, businesses: [business],
      }));
      const cell = eatbidOf(given.rows[0]?.eatbid);
      const eatbid: PanelNoticeReplayedEatbid = cell.state === "none" ? cell : {
        ...cell, verdict: roster === null ? null : verdictOf(roster, cell.value.amount, business.supplierPartyId),
      };
      return { eatbid, replayBuildId };
    });
  }
}

/**
 * 기관별 장부 읽기는 업체를 하나는 물어야 회차 줄을 낸다. 회차 칸은 업체와 상관없으므로 이 계정과 무관한 업체 하나로 읽고 업체 칸은 버린다
 * (`GetMyAuctionOutcome`과 같은 방법).
 */
const ROUND_PROBE_PARTY = 1n;

function fromPromise<Value>(run: () => Promise<Value>): Effect.Effect<Value, RegisteredBusinessForbidden | ProcurementDependencyUnavailable> {
  return Effect.tryPromise({
    try: run,
    catch: (cause) => cause instanceof RegisteredBusinessForbidden ? cause : new ProcurementDependencyUnavailable(cause),
  });
}

function waitingOf({ input, base }: NoticeRead, outcome: Exclude<MyAuctionOutcomeRecord, OpenedOutcome>): MyPanelNoticeRecord {
  const row = outcome.beforeOpening?.rows.find((entry) => entry.registeredBusinessId === input.registeredBusinessId);
  return { state: "waiting", ...base, rosterExpectedAt: outcome.rosterExpectedAt ?? null, bid: row?.bid ?? null, eatbid: eatbidOf(row?.eatbid) };
}

function eatbidOf(cell: GivenEatbid | undefined): PanelNoticeEatbid {
  if (cell?.kind === "value" && cell.basis !== "live") {
    return { state: "value", modelId: cell.modelId, basis: cell.basis, value: { rate: cell.position.baseRelativeRate, amount: cell.position.amount } };
  }
  // 이용권은 앞에서 확인했다. 그 사이에 끝났거나 줄이 없으면 값을 만들지 못한 것으로만 말한다.
  return { state: "none", reason: cell === undefined || cell.kind === "no-pass" || cell.kind === "value" ? "not-computed" : cell.kind };
}

/** 마감했는가다. 마감 시각을 모르면 개찰 시각으로 본다. 둘 다 모르면 끝났다고 할 근거가 없다. */
function closed({ deadlineAt, openedAt }: AuctionRecord, asOf: Temporal.Instant): boolean {
  const end = deadlineAt ?? openedAt;
  return end !== null && Temporal.Instant.compare(asOf, end) >= 0;
}

/** 마감 전에 준 값은 마감 시각을 알 때만 묻는다. 모르는 채 물으면 그 use case가 지금 값을 골라 화면 장부에 남긴다. */
const canReadGiven = (auction: AuctionRecord) => auction.deadlineAt !== null;

/**
 * 하한미달은 명단의 내 줄에서 읽는다. 결과 말은 유찰을 하한미달보다 먼저 내므로, 말에서 되짚으면 유찰 공고의 하한미달이 모름이 된다. 명단이 다른 개정본이면
 * 결과 말이 단정한 것만 쓴다.
 */
function ownOf(row: OpenedOutcome["rows"][number], roster: OpenedRoster | null, supplierPartyId: bigint | null): OpenedPanelNotice["own"] {
  const { result } = row;
  if (result === "not-bid" || result === "roster-pending") return null;
  const said = result === "below-floor" ? true : result === "won" || result === "above-floor" ? false : null;
  const comparable = roster !== null && supplierPartyId !== null;
  const belowFloor = said ?? (comparable ? ownBelowFloor(roster, supplierPartyId) : null);
  return { result, value: row.bid, place: comparable && belowFloor === false ? placeOf(roster, supplierPartyId) : null, belowFloor };
}

/**
 * 결과는 회차 요약이 고정한 개정본에서, 명단은 가장 새 개정본에서 온다. 줄 수가 다르면 다른 명단이라 등수와 업체를 이 결과에 붙이지 않는다
 * (`GetMyAuctionOutcome`의 순위와 같은 규칙).
 */
function openedRosterOf(view: AuctionRosterView, auction: AuctionRecord, bidderCount: number): OpenedRoster | null {
  if (view.draw === undefined || view.draw.state === "pending" || view.roster.rows.length !== bidderCount) return null;
  return {
    rows: view.roster.rows,
    belowFloor: view.draw.belowFloor,
    floorFacts: { floorRate: auction.terms?.floorRate ?? null, baseAmount: auction.baseAmount, plannedAmount: view.draw.plannedAmount },
  };
}
