/**
 * @module 책임: 학교의 처음 회차부터 지금까지(`listOrganizationRoundHistory`) use case — 명단 공개 전 회차를 뺀 끝을 정하고, 회차마다 장부와 같은 판정으로 기초금액
 * 대비 낙찰값과 하한을 매긴다 — 를 소유한다(#1612).
 */
import { maxOrganizationHistoryRounds } from "@eatbid/contracts";
import type { BaseRelativeBidRate, Clock, Temporal } from "@eatbid/domain";
import { Effect } from "effect";

import type { RoundSummaryBasis } from "../../../../platform/database/round-summary/round-summary-basis";
import type { AnalysisItemFilter } from "../../application/analysis-time-series-reader";
import { ledgerFloorOf, roundOutcomeOf, type LedgerOutcome } from "../../application/auction-ledger-row";
import { ProcurementDependencyUnavailable } from "../../application/failures";
import type { MartBuildLineage } from "../../application/mart-build-lineage";
import { OrganizationNotFound } from "../../application/organization-not-found";
import { organizationId as toOrganizationId } from "../../domain/organization-id";
import { latestPublishedOpening } from "../../shared/roster-publication/application/roster-publication";
import type { OrganizationHistoryRoundRead, OrganizationRoundHistoryReader } from "./organization-round-history-reader";

export interface ListOrganizationRoundHistoryInput {
  readonly organizationId: bigint;
  readonly itemFilter: AnalysisItemFilter;
}

export interface OrganizationHistoryRoundRecord {
  readonly auctionAttemptId: bigint;
  readonly openedAt: Temporal.Instant;
  readonly winning: BaseRelativeBidRate | null;
  readonly floor: BaseRelativeBidRate | null;
}

export interface OrganizationRoundHistoryRecord {
  readonly asOf: Temporal.Instant;
  readonly openedBefore: Temporal.Instant;
  readonly rounds: readonly OrganizationHistoryRoundRecord[];
  readonly sampleCount: number;
  readonly lineage: MartBuildLineage | null;
  readonly basis: RoundSummaryBasis | null;
}

/** 결정이 있는 회차에서는 판정이 보지 않는 칸이다. */
const ROSTER_NOT_READ = { rosterObserved: false, lowestValidRate: null, lowestValidAmount: null, validSupplierCount: 0, soloBid: null } as const;

function outcomeOf(round: OrganizationHistoryRoundRead): LedgerOutcome {
  const { decision } = round;
  return roundOutcomeOf(decision.kind === "decided"
    ? { ...round, ...ROSTER_NOT_READ, awardDecision: decision.award }
    : { ...round, ...decision, awardDecision: null });
}

function roundOf(round: OrganizationHistoryRoundRead): OrganizationHistoryRoundRecord {
  const outcome = outcomeOf(round);
  return {
    auctionAttemptId: round.auctionAttemptId,
    openedAt: round.openedAt,
    winning: outcome.state === "awarded" ? outcome.winning?.rate ?? null : null,
    floor: ledgerFloorOf(round)?.rate ?? null,
  };
}

/** 학교의 공개 사실이라 계정을 묻지 않는다. 명단을 공개하기 전 회차를 빼는 규칙은 `ListOrganizationRounds`와 같다. */
export class ListOrganizationRoundHistory {
  constructor(private readonly reader: OrganizationRoundHistoryReader, private readonly clock: Clock) {}

  execute(input: ListOrganizationRoundHistoryInput): Effect.Effect<OrganizationRoundHistoryRecord, OrganizationNotFound | ProcurementDependencyUnavailable> {
    return Effect.tryPromise({
      try: () => this.read(input),
      catch: (cause) => cause instanceof OrganizationNotFound ? cause : new ProcurementDependencyUnavailable(cause),
    });
  }

  private async read(input: ListOrganizationRoundHistoryInput): Promise<OrganizationRoundHistoryRecord> {
    const asOf = this.clock.now();
    const openedBefore = latestPublishedOpening(asOf);
    const read = await this.reader.readHistory({ ...input, openedBefore, limit: maxOrganizationHistoryRounds });
    if (read === null) throw new OrganizationNotFound(toOrganizationId(input.organizationId));
    return { asOf, openedBefore, rounds: read.rounds.map(roundOf), sampleCount: read.sampleCount, lineage: read.lineage, basis: read.basis };
  }
}
