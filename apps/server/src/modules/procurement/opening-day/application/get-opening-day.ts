/**
 * @module 책임: 개찰 하루의 공유 사실(`getOpeningDay`)에서 명단이 공개된 공고에만 하한·업체 수·점·낙찰을 싣는 경계와, 시도별 상태 건수를 줄과 같은
 * 규칙으로 세는 조립을 소유한다(ADR 0134 결정 3·5).
 */
import type { BaseRelativeBidRate, Clock, Temporal } from "@eatbid/domain";
import { Effect } from "effect";

import type { UnitOfWork } from "../../../../platform/database/unit-of-work";
import { submittedValueOf } from "../../application/auction-ledger-row";
import { ProcurementDependencyUnavailable } from "../../application/failures";
import type { KstDate } from "../../domain/kst-day";
import type { OpeningDayFactsRecord, OpeningDayPoints, OpeningDayReader, OpeningDayRoundRecord } from "./opening-day-reader";
import { countStatesBySido, openingDayStateOf, type OpeningDaySidoCountsRecord } from "./opening-day-state";
import { OpeningDayBeforeList, openingDayListWindow, OpeningDayNotOnCalendar, openingDayWindow } from "./opening-day-window";

/**
 * 상태 판정·건수·점 셈·공고를 고르는 규칙의 판이다. 하나라도 바꾸면 올린다(AGENTS 7). ETag에도 들어가 화면이 옛 셈의 본문을 계속 쓰지 않는다.
 * 개찰일 목록도 같은 판을 쓴다.
 */
export const OPENING_DAY_CALCULATION_VERSION = "opening-day-3";

/** 개찰 전에도 공고문에 있는 사실이다. 명단에서 온 값은 여기 두지 않는다. */
export type OpeningDayNoticeRecord = Pick<
  OpeningDayRoundRecord,
  | "auctionAttemptId" | "scheduledOpeningAt" | "organizationLabel" | "title" | "itemLabel" | "sidoCodeValueId" | "sigunguCodeValueId"
  | "baseAmount" | "floorRate"
>;

/** 명단이 공개된 뒤에만 있는 값이다. */
export interface OpeningDayResultRecord {
  readonly floorBaseRate: BaseRelativeBidRate | null;
  readonly bidderCount: number | null;
  readonly unobservedAmountCount: number | null;
  readonly belowFloorCount: number | null;
}

export type OpeningDayAuctionRecord = OpeningDayNoticeRecord & (
  | { readonly state: "scheduled" | "roster-pending" | "failed" }
  | {
    readonly state: "awarded";
    readonly result: OpeningDayResultRecord;
    readonly award: { readonly name: string | null; readonly baseRate: BaseRelativeBidRate | null };
    readonly submittedPoints: OpeningDayPoints;
  }
  | { readonly state: "unknown"; readonly result: OpeningDayResultRecord }
);

export interface OpeningDayRecord extends Pick<OpeningDayFactsRecord, "lineage" | "regions"> {
  readonly asOf: Temporal.Instant;
  readonly calculationVersion: string;
  readonly day: KstDate;
  readonly sidoCodeValueId: bigint | null;
  readonly bySido: readonly OpeningDaySidoCountsRecord[];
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
    OpeningDayNotOnCalendar | OpeningDayBeforeList | ProcurementDependencyUnavailable
  > {
    return Effect.tryPromise({
      try: () => this.read(input),
      catch: (cause) =>
        cause instanceof OpeningDayNotOnCalendar || cause instanceof OpeningDayBeforeList ? cause : new ProcurementDependencyUnavailable(cause),
    });
  }

  private async read(input: { readonly day: string; readonly sidoCodeValueId: bigint | null }): Promise<OpeningDayRecord> {
    // 요청당 한 번 읽는다. 모든 줄과 건수의 공개 여부를 같은 시각으로 판정한다(AGENTS 17).
    const asOf = this.clock.now();
    const { day, openedFrom, openedBefore } = openingDayWindow(input.day);
    // 낙찰 업체 이름을 이용권 없이 내는 응답이라, 날짜를 바꿔 가며 지난 명단을 끝없이 거슬러 받지 못하게 목록과 같은 1년에서 멈춘다(ADR 0134 결정 6).
    const { from } = openingDayListWindow(asOf);
    if (day < from) throw new OpeningDayBeforeList(day, from);
    const facts = await this.snapshot.run((handle) =>
      this.reader.find(handle, { openedFrom, openedBefore, sidoCodeValueId: input.sidoCodeValueId }));
    return {
      asOf,
      calculationVersion: OPENING_DAY_CALCULATION_VERSION,
      day,
      sidoCodeValueId: input.sidoCodeValueId,
      lineage: facts.lineage,
      regions: facts.regions,
      bySido: countStatesBySido(facts.groups, asOf),
      auctions: facts.rounds.map((round) => auctionOf(round, asOf)),
    };
  }
}

/** 유찰은 eaT가 명단과 예정가격을 주지 않아 공고 사실만 싣는다. 뜻밖에 자료가 있어도 상태마다 있는 칸은 그대로다. */
function auctionOf(round: OpeningDayRoundRecord, asOf: Temporal.Instant): OpeningDayAuctionRecord {
  const notice = noticeOf(round);
  const state = openingDayStateOf(round, asOf);
  if (state === "awarded") {
    return {
      ...notice,
      state,
      result: resultOf(round),
      award: { name: round.awardName, baseRate: awardRateOf(round) },
      submittedPoints: round.submittedPoints,
    };
  }
  return state === "unknown" ? { ...notice, state, result: resultOf(round) } : { ...notice, state };
}

/**
 * 낙찰 %는 명단 줄의 %와 같은 셈(금액 ÷ 기초금액)이다. 화면은 명단에서 낙찰 줄을 이 %로 찾으므로 셈이 다르면 낙찰 표시가 사라진다. 회차 요약의 %는
 * 투찰률에서 환산한 값이라 0~0.001 낮고, 금액이 없을 때만 쓴다(#1604). 요약이 null인 단가 공고는 금액이 있어도 %로 옮길 수 없다.
 */
function awardRateOf({ awardBaseRate, awardAmount, baseAmount }: OpeningDayRoundRecord): BaseRelativeBidRate | null {
  if (awardBaseRate === null || awardAmount === null) return awardBaseRate;
  return submittedValueOf(awardAmount, baseAmount)?.rate ?? null;
}

/** 칸을 하나씩 옮긴다. 펼침(`...round`)으로 옮기면 reader에 칸이 늘 때 마감 전 응답 재료에 값이 따라 들어온다. */
function noticeOf(round: OpeningDayRoundRecord): OpeningDayNoticeRecord {
  return {
    auctionAttemptId: round.auctionAttemptId,
    scheduledOpeningAt: round.scheduledOpeningAt,
    organizationLabel: round.organizationLabel,
    title: round.title,
    itemLabel: round.itemLabel,
    sidoCodeValueId: round.sidoCodeValueId,
    sigunguCodeValueId: round.sigunguCodeValueId,
    baseAmount: round.baseAmount,
    floorRate: round.floorRate,
  };
}

function resultOf(round: OpeningDayRoundRecord): OpeningDayResultRecord {
  const { floorBaseRate, rosterObserved } = round;
  return {
    floorBaseRate,
    bidderCount: rosterObserved ? round.bidderCount : null,
    unobservedAmountCount: rosterObserved ? round.unobservedAmountCount : null,
    // 하한을 화면에 내지 못하는 공고(예정가격을 모르거나 단가로 적힘)에 하한미달 수만 내면 무엇에 못 미쳤는지 말할 수 없다.
    belowFloorCount: floorBaseRate === null || !rosterObserved ? null : round.belowFloorCount,
  };
}
