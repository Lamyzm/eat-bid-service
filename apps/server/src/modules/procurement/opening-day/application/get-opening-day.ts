/**
 * @module 책임: 개찰 하루의 공유 사실(`getOpeningDay`)에서 공고마다의 상태 — 개찰 전, 명단 대기, 낙찰, 유찰, 모름 — 를 정하고, 명단이 공개된 공고에만
 * 금액·업체 수·낙찰을 싣는 경계를 소유한다(ADR 0134 결정 3·5).
 */
import { Temporal, type Clock, type Money } from "@eatbid/domain";
import { Effect } from "effect";

import type { UnitOfWork } from "../../../../platform/database/unit-of-work";
import { ledgerFloorOf, roundOutcomeOf, type LedgerValue } from "../../application/auction-ledger-row";
import { ProcurementDependencyUnavailable } from "../../application/failures";
import type { KstDate } from "../../domain/kst-day";
import { rosterPublished } from "../../shared/roster-publication/application/roster-publication";
import type { OpeningDayFactsRecord, OpeningDayReader, OpeningDayRoundRecord } from "./opening-day-reader";
import { OpeningDayNotOnCalendar, openingDayWindow } from "./opening-day-window";
import type { SubmittedAmountDeltas } from "./submitted-amount-deltas";

/** 상태 판정·하한 셈·공고를 고르는 규칙의 판이다. 하나라도 바꾸면 올린다(AGENTS 7). ETag에도 들어가 화면이 옛 셈의 본문을 계속 쓰지 않는다. */
export const OPENING_DAY_CALCULATION_VERSION = "opening-day-1";

/** 개찰 전에도 공고문에 있는 사실이다. 명단에서 온 값은 여기 두지 않는다. */
export type OpeningDayNoticeRecord = Pick<
  OpeningDayRoundRecord,
  | "auctionAttemptId" | "auctionRevisionId" | "scheduledOpeningAt" | "organizationId" | "organizationLabel" | "displayBidNo" | "title"
  | "itemLabel" | "sidoCodeValueId" | "sigunguCodeValueId" | "baseAmount" | "floorRate"
>;

/** 명단이 공개된 뒤에만 있는 값이다. */
export interface OpeningDayResultRecord {
  readonly plannedAmount: Money | null;
  readonly floor: LedgerValue | null;
  readonly bidderCount: number | null;
  readonly submittedAmountDeltas: SubmittedAmountDeltas;
  readonly belowFloorCount: number | null;
}

export type OpeningDayAuctionRecord = OpeningDayNoticeRecord & (
  | { readonly state: "scheduled" | "roster-pending" }
  | { readonly state: "awarded"; readonly result: OpeningDayResultRecord; readonly award: NonNullable<OpeningDayRoundRecord["award"]> }
  | { readonly state: "failed" | "unknown"; readonly result: OpeningDayResultRecord }
);

export interface OpeningDayRecord extends Omit<OpeningDayFactsRecord, "rounds"> {
  readonly asOf: Temporal.Instant;
  readonly calculationVersion: string;
  readonly day: KstDate;
  readonly sidoCodeValueId: bigint | null;
  readonly auctions: readonly OpeningDayAuctionRecord[];
}

export class GetOpeningDay {
  constructor(
    private readonly snapshot: UnitOfWork,
    private readonly reader: OpeningDayReader,
    private readonly clock: Clock,
  ) {}

  execute(input: { readonly day: string; readonly sidoCodeValueId: bigint | null }): Effect.Effect<
    OpeningDayRecord,
    OpeningDayNotOnCalendar | ProcurementDependencyUnavailable
  > {
    return Effect.tryPromise({
      try: () => this.read(input),
      catch: (cause) => cause instanceof OpeningDayNotOnCalendar ? cause : new ProcurementDependencyUnavailable(cause),
    });
  }

  private async read(input: { readonly day: string; readonly sidoCodeValueId: bigint | null }): Promise<OpeningDayRecord> {
    // 요청당 한 번 읽는다. 모든 줄의 공개 여부를 같은 시각으로 판정한다(AGENTS 17).
    const asOf = this.clock.now();
    const { day, openedFrom, openedBefore } = openingDayWindow(input.day);
    const { rounds, ...facts } = await this.snapshot.run((handle) =>
      this.reader.find(handle, { openedFrom, openedBefore, sidoCodeValueId: input.sidoCodeValueId, asOf }));
    return {
      ...facts,
      asOf,
      calculationVersion: OPENING_DAY_CALCULATION_VERSION,
      day,
      sidoCodeValueId: input.sidoCodeValueId,
      auctions: rounds.map((round) => auctionOf(round, asOf)),
    };
  }
}

/**
 * 순서가 규칙이다. 시각 판정이 관측보다 먼저다 — 명단이나 낙찰이 자료에 이미 있어도 공개 전이면 싣지 않는다.
 *
 * 1. 개찰 예정 시각 전이면 `scheduled`, 예정 + 20분 전이면 `roster-pending`이다.
 * 2. eaT가 낸 낙찰 결정이 있으면 `awarded`다. 하한 이상 최저가로 셈한 낙찰은 원천과 0.86% 다르므로 여기서 낙찰로 내지 않는다.
 * 3. 원천 공고 상태가 유찰이면 명단이 없어도 `failed`다.
 * 4. 명단을 받지 못했으면 `roster-pending`, 받았으면 장부 규칙으로 유찰만 가리고 나머지는 `unknown`이다.
 */
function auctionOf(round: OpeningDayRoundRecord, asOf: Temporal.Instant): OpeningDayAuctionRecord {
  const notice = noticeOf(round);
  if (Temporal.Instant.compare(asOf, round.scheduledOpeningAt) < 0) return { ...notice, state: "scheduled" };
  if (!rosterPublished(round.scheduledOpeningAt, asOf)) return { ...notice, state: "roster-pending" };
  if (round.award !== null) return { ...notice, state: "awarded", result: resultOf(round), award: round.award };
  if (round.sourceFailed) return { ...notice, state: "failed", result: resultOf(round) };
  if (!round.rosterObserved) return { ...notice, state: "roster-pending" };
  return { ...notice, state: roundOutcomeOf(round).state === "failed" ? "failed" : "unknown", result: resultOf(round) };
}

/** 칸을 하나씩 옮긴다. 펼침(`...round`)으로 옮기면 reader에 칸이 늘 때 마감 전 응답 재료에 값이 따라 들어온다. */
function noticeOf(round: OpeningDayRoundRecord): OpeningDayNoticeRecord {
  return {
    auctionAttemptId: round.auctionAttemptId,
    auctionRevisionId: round.auctionRevisionId,
    scheduledOpeningAt: round.scheduledOpeningAt,
    organizationId: round.organizationId,
    organizationLabel: round.organizationLabel,
    displayBidNo: round.displayBidNo,
    title: round.title,
    itemLabel: round.itemLabel,
    sidoCodeValueId: round.sidoCodeValueId,
    sigunguCodeValueId: round.sigunguCodeValueId,
    baseAmount: round.baseAmount,
    floorRate: round.floorRate,
  };
}

function resultOf(round: OpeningDayRoundRecord): OpeningDayResultRecord {
  const floor = ledgerFloorOf(round);
  return {
    plannedAmount: round.plannedAmount,
    floor,
    bidderCount: round.rosterObserved ? round.bidderCount : null,
    submittedAmountDeltas: round.submittedAmountDeltas,
    // 하한을 화면에 내지 못하는 공고(예정가격을 모르거나 단가로 적힘)에 하한미달 수만 내면 무엇에 못 미쳤는지 말할 수 없다.
    belowFloorCount: floor === null || !round.rosterObserved ? null : round.belowFloorCount,
  };
}
