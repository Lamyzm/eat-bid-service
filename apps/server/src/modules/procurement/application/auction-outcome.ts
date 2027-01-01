/**
 * @module 책임: 공고 상세 개찰 뒤 오른쪽 칸 — 개찰된 공고 하나에서 계정의 사업장마다 결과(`getMyAuctionOutcome`) — 를 결과 화면 장부와 같은
 * 사실·같은 말 규칙으로 모으고, 명단 공개 전에는 결과를 싣지 않는 경계를 소유한다(06 §6.1 ③, #931).
 *
 * 줄 하나의 값·말은 장부(`auction-ledger-row`·`my-auction-ledger-result`)가 정한다. 여기서 더하는 것은 계정 사업장 전부를 한 칸씩 채우는 `안 넣음`,
 * 명단의 개찰 순위, 내 값과 낙찰 값의 %p 차, 마감 전에 받은 값이다. `shownValue`는 넣었는지와 상관없이 사업장마다 마감 전에 마지막으로 본 값이다(#1617).
 * 번호로 받은 값(`ReceivedValues`)이 먼저고, 없으면 화면 장부의 값이다. 지금 다시 계산한 값으로 채우지 않는다.
 *
 * 개찰 전·명단 대기 상태에 물으면(`include=before-opening`, #1245) 사업장마다 넣은 금액과 eatbid 값 칸을 `DecideBeforeOpeningValues`에서 받아 싣는다.
 * 그 칸은 마감 전이면 보인 값을 화면 장부에 남긴다 — 이 조회가 쓰기를 따르는 유일한 갈래다.
 */
import { Temporal, type Clock } from "@eatbid/domain";
import { Effect } from "effect";

import type { TransactionHandle, UnitOfWork } from "../../../platform/database/unit-of-work";
import type { RegisteredBusinessReader } from "../../account/application/registered-business-reader";
import { auctionId } from "../domain/auction-id";
import { LEARNED_PICK_FLOOR_RATE } from "../domain/learned-pick-table";
import { rateDifference, type PercentagePointDifference } from "../domain/percentage-point-difference";
import type { AccountPassPeriod, AuctionLedgerFactRecord, AuctionLedgerReader } from "./auction-ledger-reader";
import {
  AUCTION_LEDGER_CALCULATION_VERSION,
  beforePassOf,
  insidePass,
  ledgerAmount,
  ledgerRoundRowFacts,
  ledgerRowFacts,
  ledgerShareOf,
  type LedgerBeforePass,
  type LedgerEatbid,
  type LedgerOutcome,
  type LedgerRowFacts,
  type LedgerValue,
} from "./auction-ledger-row";
import type { AuctionReader } from "./auction-reader";
import type { BeforeOpeningRecord, DecideBeforeOpeningValues } from "../auction-detail/application/before-opening-values";
import { ROSTER_PUBLISH_DELAY, rosterPublished } from "../shared/roster-publication/application/roster-publication";
import type { ServedValueRecord } from "../auction-detail/application/before-opening-fact-reader";
import type { ReceivedValueOf, ReceivedValues } from "../shared/value-split/application/received-values";
import type { AuctionRosterReader } from "./auction-roster-reader";
import { ProcurementDependencyUnavailable } from "./failures";
import { AuctionNotFound } from "./find-auction";
import type { LearnedPickLookup, LearnedPickReader } from "./learned-pick-reader";
import { partiesOf, selectMyLedgerBusinesses, type MyLedgerBusiness } from "./my-auction-ledger";
import type { MyAuctionLedgerReader } from "./my-auction-ledger-reader";
import { myAuctionLedgerResultOf, type MyAuctionLedgerResult } from "./my-auction-ledger-result";

/**
 * 공고 하나의 회차 사실을 찾을 개찰 시각 창이다. 장부 회차는 활성 요약 build가 고정한 개정본의 개찰 시각을 쓰고, 공고 머리는 가장 새
 * 개정본의 개찰 시각을 쓴다 — 개정본 사이 개찰 시각이 바뀐 공고도 같은 회차를 찾도록 하루씩 넓히고 회차 id로 고른다.
 */
const ROUND_WINDOW = Temporal.Duration.from({ hours: 24 });

/**
 * 업체로 이어진 사업장이 없어도 회차 사실(명단 관측·결과·하한·명단 줄 수)은 읽어야 한다. 기관별 장부 읽기는 물은 업체마다 그 회차 줄을
 * 내고(넣지 않았으면 `ownBidCount` 0) 회차 칸은 업체와 무관하므로, 이 계정과 상관없는 업체 id 하나로 회차 칸만 읽는다. 그 줄의 업체 칸은
 * 쓰지 않는다 — 사업장 칸은 사업장 자기 업체 줄로만 채운다. 0 같은 없는 id는 읽기 경계의 양수 검사가 막는다.
 */
const ROUND_PROBE_PARTY = 1n;

/** 결과 칸 규칙의 판이다. 장부의 줄 규칙을 함께 쓰므로 그 판을 붙인다. 앞 판의 `shownValue`는 받은 값이 아니라 다시 계산한 값이었다(#1617). */
export const AUCTION_OUTCOME_CALCULATION_VERSION = `outcome-2+${AUCTION_LEDGER_CALCULATION_VERSION}`;

export type MyAuctionOutcomeResult = MyAuctionLedgerResult | "not-bid";

export interface MyAuctionOutcomeRowRecord {
  readonly registeredBusinessId: bigint;
  readonly result: MyAuctionOutcomeResult;
  readonly bid: LedgerValue | null;
  readonly rank: { readonly rank: number; readonly of: number } | null;
  readonly gapPp: PercentagePointDifference | null;
  readonly shownValue: LedgerEatbid;
  readonly sameAsShown: boolean | null;
  /** 물었을 때만 있다(`include=before-pass`, #1150). 개찰 달에 이용권이 없던 줄의 이용권 전 값이고, 없으면 null이다. */
  readonly beforePass?: LedgerBeforePass | null;
}

export type MyAuctionOutcomeRecord =
  | {
    readonly state: "not-opened";
    readonly asOf: Temporal.Instant;
    /** 개찰 시각을 알면 명단 공개 경계(개찰 + 20분), 모르면 null이다. 개찰 전 칸을 물었을 때만 있다. */
    readonly rosterExpectedAt?: Temporal.Instant | null;
    /** 개찰 전 칸이다(`include=before-opening`, #1245). 물었을 때만 있다 — 묻지 않은 옛 화면의 응답은 옛 모양 그대로다. */
    readonly beforeOpening?: BeforeOpeningRecord;
  }
  | {
    readonly state: "roster-pending";
    readonly asOf: Temporal.Instant;
    readonly openedAt: Temporal.Instant;
    readonly rosterExpectedAt: Temporal.Instant;
    readonly businessIds: readonly bigint[];
    readonly beforeOpening?: BeforeOpeningRecord;
  }
  | {
    readonly state: "opened";
    readonly asOf: Temporal.Instant;
    readonly openedAt: Temporal.Instant;
    readonly outcome: LedgerOutcome;
    readonly floor: LedgerValue | null;
    readonly bidderCount: number;
    readonly rows: readonly MyAuctionOutcomeRowRecord[];
    readonly calculationVersion: string;
    readonly roundSummaryBuildId: bigint;
    readonly learnedValueBuild: { readonly buildId: bigint; readonly computedAt: Temporal.Instant } | null;
  };

interface RoundRead {
  readonly selected: readonly MyLedgerBusiness[];
  readonly roundSummaryBuildId: bigint | null;
  /** 이 회차의 업체마다 한 줄이다. 회차가 활성 요약에 없으면 비어 있다. 회차 칸만 쓸 때는 아무 줄이나 같다. */
  readonly facts: readonly AuctionLedgerFactRecord[];
  /** 이 계정 사업장의 업체다. 업체 칸(넣은 값·순위·eatbid 값)은 이 업체 줄에서만 읽는다. */
  readonly parties: ReadonlySet<bigint>;
  /** 확장이 이 회차에서 넣은 금액을 관측한 사업장이다. */
  readonly observed: ReadonlySet<bigint>;
  readonly passPeriods: readonly AccountPassPeriod[];
  /** 사업장이 마감 전에 번호로 받은 값이다(ADR 0148). 번호가 없으면 넘긴 값을 그대로 준다. 회차 사실을 읽지 않았으면 null이다. */
  readonly received: ReceivedValueOf | null;
}

export class GetMyAuctionOutcome {
  constructor(
    private readonly snapshot: UnitOfWork,
    private readonly businesses: RegisteredBusinessReader,
    private readonly auctions: AuctionReader,
    private readonly ledger: AuctionLedgerReader,
    private readonly myLedger: MyAuctionLedgerReader,
    private readonly roster: AuctionRosterReader,
    private readonly learned: LearnedPickReader,
    private readonly clock: Clock,
    private readonly beforeOpening: Pick<DecideBeforeOpeningValues, "decide" | "servedBeforeClose">,
    private readonly received: ReceivedValues,
  ) {}

  execute(input: {
    readonly workspaceId: bigint;
    readonly auctionAttemptId: bigint;
    readonly withBeforePass?: boolean;
    /**
     * 개찰 전·명단 대기 상태에 사업장마다 넣은 금액과 eatbid 값을 싣는다(#1245). 마감 전이면 그 값을 화면 장부에 남긴다 — 이 조회는 그때만 장부를
     * 쓴다(ADR 0068).
     */
    readonly withBeforeOpening?: boolean;
    /** 이 사업장들만 읽는다. 없으면 계정의 활성 등록 전부다. 한 사업장만 보이는 패널이 다른 사업장의 값까지 고르지 않게 한다(#1389). */
    readonly businessIds?: readonly bigint[];
  }): Effect.Effect<
    MyAuctionOutcomeRecord,
    AuctionNotFound | ProcurementDependencyUnavailable
  > {
    return Effect.tryPromise({
      try: () => this.read(input.workspaceId, input.auctionAttemptId, input.withBeforePass === true, input.withBeforeOpening === true, input.businessIds ?? null),
      catch: (cause) => cause instanceof AuctionNotFound ? cause : new ProcurementDependencyUnavailable(cause),
    });
  }

  private async read(
    workspaceId: bigint,
    auctionAttemptId: bigint,
    withBeforePass: boolean,
    withBeforeOpening: boolean,
    businessIds: readonly bigint[] | null,
  ): Promise<MyAuctionOutcomeRecord> {
    // 요청당 한 번 읽는다. 개찰·명단 공개 경계와 이용권 달이 같은 시각을 쓴다(AGENTS 17).
    const asOf = this.clock.now();
    const auction = await this.auctions.findById(auctionId(auctionAttemptId));
    if (auction === null) throw new AuctionNotFound(auctionId(auctionAttemptId));
    const { openedAt } = auction;
    if (openedAt === null || Temporal.Instant.compare(asOf, openedAt) < 0) {
      if (!withBeforeOpening) return { state: "not-opened", asOf };
      // 소유 판정은 결과 경로와 같다.
      const selected = await this.snapshot.run((handle) => selectMyLedgerBusinesses(this.businesses, handle, workspaceId, businessIds));
      return {
        state: "not-opened",
        asOf,
        rosterExpectedAt: openedAt === null ? null : openedAt.add(ROSTER_PUBLISH_DELAY),
        beforeOpening: await this.beforeOpening.decide({ workspaceId, auction, asOf, businesses: selected }),
      };
    }
    const rosterExpectedAt = openedAt.add(ROSTER_PUBLISH_DELAY);
    const published = rosterPublished(openedAt, asOf);
    const organizationId = auction.organization?.organizationId ?? null;
    const read = await this.snapshot.run((handle) => this.readRound(handle, {
      workspaceId, businessIds, auctionAttemptId, openedAt, organizationId: published ? organizationId : null,
    }));
    const pending = {
      state: "roster-pending", asOf, openedAt, rosterExpectedAt,
      businessIds: read.selected.map((business) => business.registeredBusinessId),
    } as const;
    const round = read.facts[0];
    // 명단 공개 전, 회차가 아직 활성 요약에 없음, 요약 개정본이 명단을 관측하지 못함 — 셋 다 넣었는지조차 모르는 상태다.
    if (!published || round === undefined || !round.rosterObserved || read.roundSummaryBuildId === null) {
      if (!withBeforeOpening) return pending;
      return { ...pending, beforeOpening: await this.beforeOpening.decide({ workspaceId, auction, asOf, businesses: read.selected }) };
    }
    const roundFacts = ledgerRoundRowFacts(round);
    const [ranks, lookups, served] = await Promise.all([
      this.ranks(auctionAttemptId, read, roundFacts.bidderCount),
      withBeforePass ? this.beforePassLookups(read) : NO_LOOKUPS,
      this.beforeOpening.servedBeforeClose({ workspaceId, auction, businesses: read.selected }),
    ]);
    return {
      state: "opened",
      asOf,
      openedAt,
      outcome: roundFacts.outcome,
      floor: roundFacts.floor,
      bidderCount: roundFacts.bidderCount,
      rows: read.selected.map((business) => ({
        ...rowOf(business, read, ranks, shownValueOf(business, read, round, served), roundFacts.bidderCount),
        ...(withBeforePass ? { beforePass: beforePassIn(business, read, lookups.byParty) } : {}),
      })),
      calculationVersion: AUCTION_OUTCOME_CALCULATION_VERSION,
      roundSummaryBuildId: read.roundSummaryBuildId,
      learnedValueBuild: lookups.valueBuild,
    };
  }

  private async readRound(handle: TransactionHandle, input: {
    readonly workspaceId: bigint;
    readonly businessIds: readonly bigint[] | null;
    readonly auctionAttemptId: bigint;
    readonly openedAt: Temporal.Instant;
    /** null이면 회차 사실을 읽지 않는다(명단 공개 전이거나 기관을 모름). */
    readonly organizationId: bigint | null;
  }): Promise<RoundRead> {
    // 소유 판정을 사실 조회보다 먼저 한다.
    const selected = await selectMyLedgerBusinesses(this.businesses, handle, input.workspaceId, input.businessIds);
    const parties = partiesOf(selected);
    const empty = { selected, roundSummaryBuildId: null, facts: [], parties: new Set(parties), observed: new Set<bigint>(), passPeriods: [], received: null };
    if (input.organizationId === null) return empty;
    const roundSummaryBuildId = (await this.ledger.roundSummaryBasis(handle))?.buildId ?? null;
    if (roundSummaryBuildId === null) return empty;
    const window = { openedFrom: input.openedAt.subtract(ROUND_WINDOW), openedBefore: input.openedAt.add(ROUND_WINDOW) };
    const facts = (await this.ledger.findByOrganization(handle, {
      ...window,
      organizationId: input.organizationId,
      supplierPartyIds: parties.length === 0 ? [ROUND_PROBE_PARTY] : parties,
      withWinner: false,
    })).filter((fact) => fact.auctionAttemptId === input.auctionAttemptId);
    const observed = selected.length === 0 ? [] : await this.myLedger.findObservedRounds(handle, {
      ...window,
      registeredBusinessIds: selected.map((business) => business.registeredBusinessId),
    });
    return {
      selected,
      roundSummaryBuildId,
      facts,
      parties: new Set(parties),
      observed: new Set(observed.filter((entry) => entry.round.auctionAttemptId === input.auctionAttemptId).map((entry) => entry.registeredBusinessId)),
      passPeriods: await this.ledger.listPassPeriods(handle, input.workspaceId),
      received: await this.received.read(handle, input),
    };
  }

  /**
   * 업체마다 eaT 개찰 순위 중 가장 앞 순위다. 순위는 명단 원천 열(RNK)이라 우리가 세지 않는다. 이 계정 업체가 넣지 않았으면 읽지 않는다.
   *
   * 명단 읽기는 최신 개정본이고 장부 사실은 활성 요약 build가 고정한 개정본이다. 둘의 명단 줄 수가 다르면 다른 개정본의 명단이라 순위를
   * 모름(null)으로 둔다 — 다른 명단의 순위를 이 결과 옆에 붙이지 않는다(AGENTS 3).
   */
  private async ranks(auctionAttemptId: bigint, read: RoundRead, bidderCount: number): Promise<ReadonlyMap<bigint, number>> {
    if (!read.facts.some((fact) => read.parties.has(fact.supplierPartyId) && fact.ownBidCount > 0)) return new Map();
    const roster = await this.roster.find({ auctionId: auctionId(auctionAttemptId), revisionId: null });
    if (roster === null || roster.rows.length !== bidderCount) return new Map();
    const ranks = new Map<bigint, number>();
    for (const row of roster.rows) {
      if (row.rank === null) continue;
      const known = ranks.get(row.supplierPartyId);
      if (known === undefined || row.rank < known) ranks.set(row.supplierPartyId, row.rank);
    }
    return ranks;
  }

  /**
   * 이용권 전 값의 재료다. 하한율 90이고 이용권 밖인 업체 줄만 묻는다(결과 화면 장부와 같은 규칙). 개찰된 지난 공고라 앞으로 넣을 값이 아니다.
   * 읽기 실패는 503이다 — 값이 있는 공고를 없다고 말하지 않는다.
   */
  private async beforePassLookups(read: RoundRead): Promise<BeforePassLookups> {
    const byParty = new Map<bigint, LearnedPickLookup | undefined>();
    let valueBuild: { readonly buildId: bigint; readonly computedAt: Temporal.Instant } | null = null;
    for (const fact of read.facts) {
      if (!read.parties.has(fact.supplierPartyId) || fact.floorRate !== LEARNED_PICK_FLOOR_RATE) continue;
      if (insidePass(read.passPeriods, fact.openedAt)) continue;
      const values = await this.learned.read({ supplierPartyId: fact.supplierPartyId, auctionAttemptIds: [fact.auctionAttemptId] });
      byParty.set(fact.supplierPartyId, values.byAuction.get(fact.auctionAttemptId));
      valueBuild ??= values.valueBuild;
    }
    return { byParty, valueBuild };
  }
}

interface BeforePassLookups {
  readonly byParty: ReadonlyMap<bigint, LearnedPickLookup | undefined>;
  readonly valueBuild: { readonly buildId: bigint; readonly computedAt: Temporal.Instant } | null;
}

const NO_LOOKUPS: BeforePassLookups = { byParty: new Map(), valueBuild: null };

/**
 * 사업장이 마감 전에 마지막으로 본 값이다. 이용권 밖이면 그때 값을 봤더라도 `outside-pass`다. 업체로 이어지지 않은 사업장도 번호나 전국 규칙 값을 받으므로
 * 회차의 기초금액으로 금액을 낸다. 번호는 같은 공고를 연 다른 계정의 요청으로도 정해진다. 그래서 이 계정이 본 기록이 없으면 번호가 있어도 값을 내지
 * 않는다(ADR 0156 결정 2).
 */
function shownValueOf(
  { registeredBusinessId }: MyLedgerBusiness,
  read: RoundRead,
  { openedAt, baseAmount }: AuctionLedgerFactRecord,
  served: ReadonlyMap<bigint, ServedValueRecord>,
): LedgerEatbid {
  if (!insidePass(read.passPeriods, openedAt)) return { state: "none", reason: "outside-pass" };
  const seen = served.get(registeredBusinessId);
  if (seen === undefined) return { state: "none", reason: "not-computed" };
  const fromLedger: LedgerEatbid = {
    state: "value",
    value: { rate: seen.baseRelativeRate, amount: ledgerAmount(baseAmount, seen.baseRelativeRate) },
    modelVersion: seen.methodVersion,
  };
  return read.received === null ? fromLedger : read.received(registeredBusinessId, baseAmount, fromLedger);
}

function factOf({ supplierPartyId }: MyLedgerBusiness, read: RoundRead): AuctionLedgerFactRecord | undefined {
  return supplierPartyId === null ? undefined : read.facts.find((candidate) => candidate.supplierPartyId === supplierPartyId);
}

/** 이용권 전 값이다. 업체로 이어지지 않았거나 명단에 그 업체 줄이 없으면 물을 사실이 없어 null이다. */
function beforePassIn(business: MyLedgerBusiness, read: RoundRead, byParty: BeforePassLookups["byParty"]): LedgerBeforePass | null {
  const fact = factOf(business, read);
  return fact === undefined ? null : beforePassOf(fact, ledgerShareOf(read.passPeriods, fact.openedAt), byParty.get(fact.supplierPartyId));
}

/**
 * 사업장 한 칸이다. 순서가 규칙이다.
 * 1. 업체로 이어졌고 명단에 그 업체 줄이 있으면 장부 줄 그대로다(값·말).
 * 2. 명단에 줄이 없는데 확장이 넣은 금액을 봤으면 장부와 같은 `결과 모름`이다 — 넣었다는 관측을 "안 넣음"으로 바꾸지 않는다.
 * 3. 그 밖은 명단을 관측한 회차라 `안 넣음`이다.
 */
function rowOf(
  business: MyLedgerBusiness,
  read: RoundRead,
  ranks: ReadonlyMap<bigint, number>,
  shownValue: LedgerEatbid,
  bidderCount: number,
): MyAuctionOutcomeRowRecord {
  const fact = factOf(business, read);
  const facts: LedgerRowFacts | null = fact === undefined || fact.ownBidCount === 0 ? null : ledgerRowFacts(fact);
  const own = facts?.own ?? null;
  if (facts === null || own === null) {
    // 명단을 관측한 회차라 장부 규칙으로는 `결과 모름`이다(myAuctionLedgerResultOf 1번).
    const result: MyAuctionOutcomeResult = read.observed.has(business.registeredBusinessId) ? "unknown" : "not-bid";
    return { registeredBusinessId: business.registeredBusinessId, result, bid: null, rank: null, gapPp: null, shownValue, sameAsShown: null };
  }
  const rank = fact === undefined ? undefined : ranks.get(fact.supplierPartyId);
  const winning = facts.outcome.state === "awarded" ? facts.outcome.winning : null;
  const bid = own.value;
  return {
    registeredBusinessId: business.registeredBusinessId,
    result: myAuctionLedgerResultOf(facts, true),
    bid,
    rank: rank === undefined ? null : { rank, of: bidderCount },
    gapPp: bid === null || winning === null ? null : rateDifference(bid.rate, winning.rate),
    shownValue,
    // 넣은 금액은 원으로 입력하므로 원 금액으로 견준다. 같은 %라도 원 단위 올림이 다르면 다르게 넣은 것이다.
    sameAsShown: bid === null || shownValue.state !== "value" ? null : bid.amount.amount === shownValue.value.amount.amount,
  };
}
