/**
 * @module 책임: 낙찰 업체 순위 — 요청 계정의 고른 사업장들이 고른 달 구간에 넣은 공고의 낙찰 업체를 공고 단위로 세어 상위 업체·고른 사업장의
 * 순위·달마다 누적 순위·고른 업체의 낙찰 공고를 모으는 use case를 소유한다(PDR-0038 결정 9, #1242).
 */
import { Temporal, type Clock } from "@eatbid/domain";
import { Effect } from "effect";

import type { UnitOfWork } from "../../../platform/database/unit-of-work";
import { RegisteredBusinessForbidden } from "../../account/application/account-repository";
import type { RegisteredBusinessReader } from "../../account/application/registered-business-reader";
import { kstMonthsBetween, kstMonthSpan, shiftKstMonth, type KstMonth } from "../domain/kst-month";
import type { AuctionLedgerFactRecord } from "./auction-ledger-reader";
import type { LedgerValue } from "./auction-ledger-row";
import { ProcurementDependencyUnavailable } from "./failures";
import { RESULT_PERIODS_CALCULATION_VERSION, RESULT_PERIODS_FIRST_MONTH, servedSpan, type ResultPeriodsRange } from "./get-my-result-periods";
import { partiesOf, selectMyLedgerBusinesses, type MyLedgerBusiness } from "./my-auction-ledger";
import { candidatesOf, type Candidate } from "./my-auction-ledger-candidates";
import type { MyAuctionLedgerReader } from "./my-auction-ledger-reader";
import type { MyAuctionLedgerResult } from "./my-auction-ledger-result";
import { resultWindow, spanThrough, type MyResultTallyReader } from "./my-result-tallies";
import type { ResultSpan } from "./result-period-tally";
import type { SupplierPartyLabelReader } from "./supplier-party-label-reader";
import {
  cumulativeRanking,
  rankedWinners,
  winnerCounts,
  WINNER_RANKING_TOP,
  type WinnerLabels,
  type WinnerRankRecord,
} from "./winner-ranking";

/** 구간을 고르지 않았을 때의 달 수다 — 이번 달까지 12달(홈 `낙찰 1위 업체`, PDR-0038 결정 1). */
export const WINNER_RANKING_DEFAULT_MONTHS = 12;
/** 고른 업체의 낙찰 공고 상한이다. 공개 계약 `maxWinnerRankingAuctions`와 같다. */
export const WINNER_RANKING_MAX_AUCTIONS = 500;
/**
 * 순위 셈의 판이다. 공고 고르기와 결과 말은 결과 기간 집계 판을 따르므로 함께 적는다. 순위 규칙(같은 수의 순위·순서, 누적 달 수)을 바꾸면 앞
 * 판을 올린다(AGENTS 7).
 */
export const WINNER_RANKING_CALCULATION_VERSION = `winners-1+${RESULT_PERIODS_CALCULATION_VERSION}`;

export interface LabeledWinnerRank extends WinnerRankRecord {
  readonly label: string | null;
  /** 그 업체가 요청 계정의 사업장이면 그 사업장(둘이면 작은 id)이다. */
  readonly registeredBusinessId: bigint | null;
}

export interface WinnerRankingAuctionRecord {
  readonly auctionAttemptId: bigint;
  readonly openedAt: Temporal.Instant;
  readonly organizationId: bigint;
  readonly organizationLabel: string | null;
  readonly itemLabel: string | null;
  readonly bidderCount: number | null;
  readonly floor: LedgerValue | null;
  readonly winning: LedgerValue | null;
  readonly mine: readonly { readonly registeredBusinessId: bigint; readonly value: LedgerValue | null; readonly result: MyAuctionLedgerResult }[];
}

export interface MyWinnerRankingRecord {
  readonly asOf: Temporal.Instant;
  readonly calculationVersion: string;
  readonly span: ResultSpan;
  readonly entered: number;
  readonly awarded: number;
  readonly winnerCount: number;
  readonly top: readonly LabeledWinnerRank[];
  readonly businesses: readonly {
    readonly registeredBusinessId: bigint;
    readonly linked: boolean;
    readonly rank: number | null;
    readonly auctionCount: number;
  }[];
  /** 묻지 않았으면 null이다. */
  readonly cumulative: {
    readonly months: readonly { readonly month: KstMonth; readonly top: readonly LabeledWinnerRank[] }[];
    readonly series: readonly { readonly supplierPartyId: bigint; readonly label: string | null; readonly counts: readonly number[] }[];
  } | null;
  /** 업체를 고르지 않았으면 null이다. */
  readonly winner: {
    readonly supplierPartyId: bigint;
    readonly label: string | null;
    readonly rank: number | null;
    readonly auctionCount: number;
    readonly total: number;
    readonly auctions: readonly WinnerRankingAuctionRecord[];
  } | null;
  readonly roundSummaryBuildId: bigint | null;
}

export interface GetMyWinnerRankingInput {
  readonly workspaceId: bigint;
  /** null이면 계정의 활성 등록 사업장 전부다. */
  readonly businessIds: readonly bigint[] | null;
  readonly range: ResultPeriodsRange;
  readonly includeCumulative: boolean;
  readonly winnerId: bigint | null;
}

export type MyWinnerRankingFailure = ProcurementDependencyUnavailable | RegisteredBusinessForbidden;

/**
 * 센 구간이다. 끝 달은 결과 기간 집계와 같은 규칙으로 기록 구간 안에 넣고, 첫 달을 고르지 않았으면 끝 달까지 12달이다 — 기록 첫 달보다 앞이면
 * 기록 첫 달이다.
 */
export function winnerRankingSpan(record: ResultSpan, range: ResultPeriodsRange): ResultSpan {
  const served = servedSpan(record, range);
  if (range.fromMonth !== null) return served;
  const twelve = shiftKstMonth(served.throughMonth, 1 - WINNER_RANKING_DEFAULT_MONTHS);
  return { fromMonth: kstMonthSpan(record.fromMonth, twelve) < 1 ? record.fromMonth : twelve, throughMonth: served.throughMonth };
}

export class GetMyWinnerRanking {
  constructor(
    private readonly snapshot: UnitOfWork,
    private readonly tallies: MyResultTallyReader,
    private readonly businesses: RegisteredBusinessReader,
    private readonly ledgerRows: MyAuctionLedgerReader,
    private readonly labels: SupplierPartyLabelReader,
    private readonly clock: Clock,
  ) {}

  execute(input: GetMyWinnerRankingInput): Effect.Effect<MyWinnerRankingRecord, MyWinnerRankingFailure> {
    return Effect.tryPromise({
      try: () => this.read(input),
      catch: (cause) => cause instanceof RegisteredBusinessForbidden ? cause : new ProcurementDependencyUnavailable(cause),
    });
  }

  private async read(input: GetMyWinnerRankingInput): Promise<MyWinnerRankingRecord> {
    // 요청당 한 번 읽는다. 창의 끝과 이번 달이 같은 시각을 쓴다(AGENTS 17).
    const { asOf, span: record } = spanThrough(RESULT_PERIODS_FIRST_MONTH, this.clock);
    const span = winnerRankingSpan(record, input.range);
    // 공고 고르기는 결과 기간 집계와 같은 칸이다 — 같은 구간이면 넣은 공고 수가 같다. 소유 판정(남의 사업장 403)도 여기서 먼저 한다.
    const tally = await this.tallies.read(this.snapshot, { workspaceId: input.workspaceId, businessIds: input.businessIds, span, asOf, withWinner: true });
    const auctions = tally.tallies.auctionWinners(span);
    const counts = winnerCounts(auctions);
    const selectedParties = partiesOf(tally.selected);
    const wonByWinner = input.winnerId === null
      ? []
      : auctions.flatMap((auction) => auction.winnerPartyId === input.winnerId ? [auction.auctionAttemptId] : []);
    // 이름·내 사업장 표시·고른 업체의 공고는 셈이 끝난 뒤 보일 업체만 읽는다. 낙찰 공고 사실은 장부와 같은 읽기라 표의 값이 장부와 같다.
    const read = await this.snapshot.run(async (handle) => {
      const account = input.businessIds === null ? tally.selected : await selectMyLedgerBusinesses(this.businesses, handle, input.workspaceId, null);
      const labels = await this.labels.findLabels(handle, [...counts.keys(), ...selectedParties, ...input.winnerId === null ? [] : [input.winnerId]]);
      if (wonByWinner.length === 0) return { account, labels, roster: [], observed: [] };
      const window = { ...resultWindow(span, asOf), auctionAttemptIds: wonByWinner };
      const roster = selectedParties.length === 0 ? [] : await this.ledgerRows.findRosterFacts(handle, { ...window, supplierPartyIds: selectedParties });
      const observed = await this.ledgerRows.findObservedRounds(handle, {
        ...window,
        registeredBusinessIds: tally.selected.map((business) => business.registeredBusinessId),
      });
      return { account, labels, roster, observed };
    });
    const ranked = rankedWinners(counts, read.labels);
    const labeled = labelerOf(read.labels, read.account);
    const rankOf = new Map(ranked.map((rank) => [rank.supplierPartyId, rank]));
    const cumulative = input.includeCumulative
      ? cumulativeRanking({ months: kstMonthsBetween(span.fromMonth, span.throughMonth), auctions, labels: read.labels, alsoParties: selectedParties })
      : null;
    const winnerRank = input.winnerId === null ? undefined : rankOf.get(input.winnerId);
    const winnerAuctions = input.winnerId === null ? [] : winnerAuctionsOf(read, tally.selected, new Set(wonByWinner));
    return {
      asOf,
      calculationVersion: WINNER_RANKING_CALCULATION_VERSION,
      span,
      entered: auctions.length,
      awarded: auctions.filter((auction) => auction.winnerPartyId !== null).length,
      winnerCount: counts.size,
      top: ranked.slice(0, WINNER_RANKING_TOP).map(labeled),
      businesses: tally.selected.map((business) => {
        const rank = business.supplierPartyId === null ? undefined : rankOf.get(business.supplierPartyId);
        return {
          registeredBusinessId: business.registeredBusinessId,
          linked: business.supplierPartyId !== null,
          rank: rank?.rank ?? null,
          auctionCount: rank?.auctionCount ?? 0,
        };
      }),
      cumulative: cumulative === null ? null : {
        months: cumulative.months.map(({ month, top }) => ({ month, top: top.map(labeled) })),
        series: cumulative.series.map(({ supplierPartyId, counts: monthly }) => ({ supplierPartyId, label: read.labels.get(supplierPartyId) ?? null, counts: monthly })),
      },
      winner: input.winnerId === null ? null : {
        supplierPartyId: input.winnerId,
        label: read.labels.get(input.winnerId) ?? null,
        rank: winnerRank?.rank ?? null,
        auctionCount: winnerRank?.auctionCount ?? 0,
        total: winnerAuctions.length,
        auctions: winnerAuctions.slice(0, WINNER_RANKING_MAX_AUCTIONS),
      },
      roundSummaryBuildId: tally.roundSummaryBuildId,
    };
  }
}

/** 순위 줄에 이름과 `내 사업장`을 붙인다. 업체 하나가 계정의 사업장 둘에 이어져 있으면 작은 id다. */
function labelerOf(labels: WinnerLabels, account: readonly MyLedgerBusiness[]): (rank: WinnerRankRecord) => LabeledWinnerRank {
  const businessOf = new Map<bigint, bigint>();
  for (const business of [...account].sort((left, right) => (left.registeredBusinessId < right.registeredBusinessId ? -1 : 1))) {
    if (business.supplierPartyId !== null && !businessOf.has(business.supplierPartyId)) businessOf.set(business.supplierPartyId, business.registeredBusinessId);
  }
  return (rank) => ({ ...rank, label: labels.get(rank.supplierPartyId) ?? null, registeredBusinessId: businessOf.get(rank.supplierPartyId) ?? null });
}

/**
 * 고른 업체가 낙찰한 내 공고다. 줄은 장부와 같은 합치기(`candidatesOf`)로 만들고 공고마다 묶는다 — 내 값과 결과는 사업장마다다. 개찰 늦은
 * 순이고 같은 시각이면 공고 id 큰 순이다.
 */
function winnerAuctionsOf(
  read: { readonly roster: readonly AuctionLedgerFactRecord[]; readonly observed: Parameters<typeof candidatesOf>[0]["observed"] },
  selected: readonly MyLedgerBusiness[],
  wanted: ReadonlySet<bigint>,
): WinnerRankingAuctionRecord[] {
  const facts = new Map<bigint, Pick<AuctionLedgerFactRecord, "rosterObserved" | "itemLabel">>();
  for (const fact of read.roster) facts.set(fact.auctionAttemptId, fact);
  for (const { round } of read.observed) if (!facts.has(round.auctionAttemptId)) facts.set(round.auctionAttemptId, round);
  const byAuction = new Map<bigint, Candidate[]>();
  for (const candidate of candidatesOf({ selected, roster: read.roster, observed: read.observed })) {
    const id = candidate.facts.auctionAttemptId;
    if (wanted.has(id)) byAuction.set(id, [...byAuction.get(id) ?? [], candidate]);
  }
  return [...byAuction].flatMap(([auctionAttemptId, candidates]) => {
    const first = candidates[0];
    if (first === undefined) return [];
    const { facts: row } = first;
    const fact = facts.get(auctionAttemptId);
    return [{
      auctionAttemptId,
      openedAt: row.openedAt,
      organizationId: row.organizationId,
      organizationLabel: row.organizationLabel,
      itemLabel: fact?.itemLabel ?? null,
      // 명단을 관측하지 못한 회차는 줄 수가 0이 아니라 모름이다.
      bidderCount: fact?.rosterObserved === true ? row.bidderCount : null,
      floor: row.floor,
      winning: row.outcome.state === "awarded" ? row.outcome.winning : null,
      mine: [...candidates]
        .sort((left, right) => (left.registeredBusinessId < right.registeredBusinessId ? -1 : 1))
        .map((candidate) => ({ registeredBusinessId: candidate.registeredBusinessId, value: candidate.facts.own?.value ?? null, result: candidate.result })),
    }];
  }).sort((left, right) => Temporal.Instant.compare(right.openedAt, left.openedAt) || (left.auctionAttemptId < right.auctionAttemptId ? 1 : -1));
}
