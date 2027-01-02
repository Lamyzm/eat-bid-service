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
import { roundOutcomeOf, roundWinnerOf } from "../../application/auction-ledger-row";
import type { GetMyAuctionOutcome, MyAuctionOutcomeRecord } from "../../application/auction-outcome";
import type { AuctionReader, AuctionRecord } from "../../application/auction-reader";
import type { AuctionRosterIntegrityError } from "../../application/auction-roster-reader";
import { ProcurementDependencyUnavailable } from "../../application/failures";
import { AuctionNotFound } from "../../application/find-auction";
import { ledgerOpenedRange, organizationLedgerWindow } from "../../application/get-auction-ledger";
import type { AuctionRosterView, GetAuctionRoster } from "../../application/get-auction-roster";
import { selectMyLedgerBusinesses, type MyLedgerBusiness } from "../../application/my-auction-ledger";
import { findOpenAuctionByBidNo } from "../../application/open-auction-by-bid-number";
import type { OpenAuctionReader } from "../../application/open-auction-reader";
import { auctionId } from "../../domain/auction-id";
import { latestPublishedOpening } from "../../shared/roster-publication/application/roster-publication";
import type { ClosedNoticeReader } from "./closed-notice-reader";
import { canReadGiven, eatbidOf, givenEatbidFor, openedEatbid, type OpenedEatbidPorts } from "./opened-eatbid";
import { belowFloorCountOf, ownBelowFloor, placeOf, runnerUpOf, type OpenedRoster } from "./opened-roster";
import { myBusinessesOnNotice, NO_PANEL_NOTICE_INCLUDES, recentYearOf, type PanelNoticeExtraPorts, type PanelNoticeIncludes } from "./panel-notice-extras";
import type { MyPanelNoticeRecord, OpenedOutcome, OpenedPanelNotice, PanelNoticeBase } from "./panel-notice-record";
import { pastAwardsOf } from "./past-awards";

/** 지난 낙찰을 고르는 기간·순서, 등수·하한미달 셈, eatbid 값 판정 가운데 하나라도 바꾸면 올린다(AGENTS 7). */
export const PANEL_NOTICE_CALCULATION_VERSION = "panel-notice-2";
/** 지난 낙찰을 찾는 개찰 달 수다. 방학이 끼거나 88% 공고가 드문 학교에서도 몇 건은 나오도록 학교 화면의 긴 기간을 쓴다. */
const PAST_AWARD_MONTHS = 24;
/** 회차 요약과 같은 취소 표지다. 열린 공고 목록은 이 공고를 이미 뺀다. */
const CANCELLED_STATUS_NAME = "공고취소";
/** 마감 공고를 찾아 거슬러 가는 길이다. 사장님이 eaT에서 다시 여는 공고는 대개 최근 것이라 한 해만 본다. */
const CLOSED_NOTICE_LOOKBACK = Temporal.Duration.from({ hours: 24 * 365 });

export interface GetMyPanelNoticeInput {
  readonly workspaceId: bigint;
  readonly registeredBusinessId: bigint;
  /** eaT 화면에서 읽은 공고번호-차수다. 계약 schema가 꼴을 이미 확인했다. */
  readonly bidNo: string;
  /** 보내지 않으면 아무것도 덧붙이지 않는다. */
  readonly include?: PanelNoticeIncludes;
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
  constructor(private readonly ports: OpenedEatbidPorts & PanelNoticeExtraPorts & {
    readonly access: Pick<CheckAuctionAmountAccess, "holdsPass">;
    readonly openAuctions: OpenAuctionReader;
    readonly closedNotices: ClosedNoticeReader;
    readonly auctions: AuctionReader;
    readonly ledger: Pick<AuctionLedgerReader, "findByOrganization" | "roundSummaryBasis">;
    readonly outcome: Pick<GetMyAuctionOutcome, "execute">;
    readonly roster: Pick<GetAuctionRoster, "execute">;
    readonly clock: Clock;
  }) {}

  /** 최근 1년은 공고와 상관없는 숫자라 공고 기록과 나란히 읽는다. 소유 판정은 두 읽기가 저마다 한다. */
  execute(input: GetMyPanelNoticeInput): Effect.Effect<MyPanelNoticeRecord, GetMyPanelNoticeFailure> {
    const record = this.recordOf(input);
    if (input.include?.recentYear !== true) return record;
    return Effect.all([record, recentYearOf(this.ports, { ...input, comparedWon: input.include.recentYearComparedWon === true })], { concurrency: "unbounded" })
      .pipe(Effect.map(([found, recentYear]) => "auction" in found ? { ...found, recentYear } : found));
  }

  private recordOf(input: GetMyPanelNoticeInput): Effect.Effect<MyPanelNoticeRecord, GetMyPanelNoticeFailure> {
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

  /**
   * 순서가 권한 경계다. 등록 소유를 먼저, 이용권을 그다음에 보고, 공고가 있는지는 둘을 지난 뒤에만 답한다. 이용권이 없는 계정에 공고 사실을 내는 것은
   * `without-pass`로 물은 요청뿐이고, 마감 전에 준 값은
   * 여기서 뺀다. 그 값을 읽는 조회는 마감 뒤에 장부를 그대로 내고 이용권을 보지 않는다(`givenEatbidFor`·`openedEatbid`).
   */
  private async readNotice(
    input: GetMyPanelNoticeInput,
    asOf: Temporal.Instant,
  ): Promise<NoticeRead | Extract<MyPanelNoticeRecord, { state: "no-pass" | "auction-not-found" }>> {
    const { ports } = this;
    const include = input.include ?? NO_PANEL_NOTICE_INCLUDES;
    const [business] = await ports.snapshot.run((handle) =>
      selectMyLedgerBusinesses(ports.businesses, handle, input.workspaceId, [input.registeredBusinessId]));
    if (business === undefined) throw new RegisteredBusinessForbidden();
    const pass = await ports.access.holdsPass(input.workspaceId) ? "active" as const : "none" as const;
    if (pass === "none" && !include.withoutPass) return { state: "no-pass" };
    const located = await this.locate(input, business, asOf);
    const auction = located === null ? null : await ports.auctions.findById(auctionId(located.auctionAttemptId));
    if (located === null || auction === null) return { state: "auction-not-found" };
    const [{ base, round }, myBusinesses] = await Promise.all([
      this.roundsOf(auction, asOf),
      include.myBusinesses
        ? myBusinessesOnNotice(ports, { workspaceId: input.workspaceId, auctionAttemptId: located.auctionAttemptId })
        : undefined,
    ]);
    return {
      input,
      business,
      listedOpen: located.listedOpen,
      round,
      base: {
        ...base,
        ...(include.withoutPass ? { pass } : {}),
        ...(myBusinesses === undefined ? {} : { myBusinesses }),
        ...(include.itemLabel ? { itemLabel: auction.classification?.itemLabel ?? null } : {}),
      },
    };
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
    const { ports } = this;
    return Effect.gen(function* () {
      const eatbid = yield* openedEatbid(ports, {
        workspaceId: input.workspaceId, pass: base.pass, business, auction: base.auction, asOf: base.asOf, round, roster,
      });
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
        ...eatbid,
      };
      return opened;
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
  return {
    state: "waiting",
    ...base,
    rosterExpectedAt: outcome.rosterExpectedAt ?? null,
    bid: row?.bid ?? null,
    eatbid: givenEatbidFor(base.pass, eatbidOf(row?.eatbid)),
  };
}

/** 마감했는가다. 마감 시각을 모르면 개찰 시각으로 본다. 둘 다 모르면 끝났다고 할 근거가 없다. */
function closed({ deadlineAt, openedAt }: AuctionRecord, asOf: Temporal.Instant): boolean {
  const end = deadlineAt ?? openedAt;
  return end !== null && Temporal.Instant.compare(asOf, end) >= 0;
}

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
