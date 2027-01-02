/**
 * @module 책임: 운영자가 고른 eaT 업체 하나의 공고 장부를 개찰 사실과 그 개찰 달 기준 eatbid 값(학습 값, 없으면 계산식 값)으로 모으는
 * use case를 소유한다(#403).
 *
 * 사장님 장부(`GetAuctionLedger`)와 줄 사실은 같은 규칙(`ledgerRowFacts`)으로 만들고 값 칸만 다르다. 운영자는 이용권과 상관없이 어느
 * 업체든 본다(ADR 0089 결정 7). 영업 상대처럼 학습 값을 계산한 적 없는 업체도 보므로, 학습 값이 없는 공고는 그 개찰 달의 맞춤 창(개찰 달
 * 앞 달들)으로 고른 계산식 값을 싣는다 — 둘 다 개찰 달이 오기 전 자료로만 고른 값이라 "그때 우리 값이었으면"이다. 사장님 장부는 지금
 * 계산식 값을 싣지 않는 규칙을 그대로 둔다.
 */
import { Temporal, type Clock } from "@eatbid/domain";
import { Effect } from "effect";

import type { UnitOfWork } from "../../../platform/database/unit-of-work";
import { KST_TIME_ZONE, kstMonthFirstDayText, kstMonthOf, kstMonthSpan, shiftKstMonth, type KstMonth } from "../domain/kst-month";
import { LEARNED_PICK_FLOOR_RATE } from "../domain/learned-pick-table";
import type { AuctionLedgerFactRecord, AuctionLedgerReader } from "./auction-ledger-reader";
import {
  AUCTION_LEDGER_CALCULATION_VERSION,
  learnedValueOf,
  ledgerAmount,
  ledgerRowFacts,
  type LedgerRowFacts,
  type LedgerValue,
} from "./auction-ledger-row";
import { marketPickFor, type DecideMarketPick, type MarketPickDecision } from "./decide-market-pick";
import { ProcurementDependencyUnavailable } from "./failures";
import { AuctionLedgerWindowInvalid, MAX_AUCTION_LEDGER_MONTHS } from "./get-auction-ledger";
import type { LearnedPickReader } from "./learned-pick-reader";
import type { OperatorFirmReader, OperatorFirmRecord } from "./operator-firm-reader";
import { OperatorFirmNotFound } from "./operator-firms";

export type OperatorFirmLedgerEatbid =
  | { readonly state: "value"; readonly kind: "learned" | "formula"; readonly value: LedgerValue; readonly version: string }
  | { readonly state: "none"; readonly reason: "not-computed" };

export interface OperatorFirmLedgerRowRecord extends LedgerRowFacts {
  /** 업체가 넣은 공고만 읽으므로 늘 있다. */
  readonly own: NonNullable<LedgerRowFacts["own"]>;
  readonly eatbid: OperatorFirmLedgerEatbid;
}

export interface OperatorFirmLedgerRecord {
  readonly asOf: Temporal.Instant;
  readonly calculationVersion: string;
  readonly window: { readonly fromMonth: KstMonth; readonly throughMonth: KstMonth };
  readonly roundSummaryBuildId: bigint | null;
  readonly learnedValueBuild: { readonly buildId: bigint; readonly computedAt: Temporal.Instant } | null;
  readonly firm: OperatorFirmRecord;
  readonly rows: readonly OperatorFirmLedgerRowRecord[];
}

export type OperatorFirmLedgerFailure = ProcurementDependencyUnavailable | OperatorFirmNotFound | AuctionLedgerWindowInvalid;

function monthStart(month: KstMonth): Temporal.Instant {
  return Temporal.PlainDate.from(kstMonthFirstDayText(month)).toZonedDateTime(KST_TIME_ZONE).toInstant();
}

function earlier(left: Temporal.Instant, right: Temporal.Instant): Temporal.Instant {
  return Temporal.Instant.compare(left, right) <= 0 ? left : right;
}

/** 계산식 값은 업체 하나가 넣는 공고의 한 장 자리다 — 운영자가 보는 업체는 그 업체 혼자다. */
function formulaValueOf(fact: AuctionLedgerFactRecord, decision: MarketPickDecision | undefined): OperatorFirmLedgerEatbid | null {
  if (decision === undefined) return null;
  const result = marketPickFor(decision, fact);
  if (result.state !== "applicable") return null;
  const rate = result.single.baseRelativeRate;
  return { state: "value", kind: "formula", value: { rate, amount: ledgerAmount(fact.baseAmount, rate) }, version: decision.method.version };
}

export class GetOperatorFirmLedger {
  constructor(
    private readonly snapshot: UnitOfWork,
    private readonly firms: OperatorFirmReader,
    private readonly reader: AuctionLedgerReader,
    private readonly learned: LearnedPickReader,
    private readonly decideMarketPick: Pick<DecideMarketPick, "decide">,
    private readonly clock: Clock,
  ) {}

  execute(input: {
    readonly supplierPartyId: bigint;
    readonly fromMonth: KstMonth;
    readonly throughMonth: KstMonth;
    /** 계산식 값을 셈하지 않는다. 달마다 맞춤을 고르는 일이 이 조회에서 가장 느리다. */
    readonly skipFormula?: boolean;
  }): Effect.Effect<OperatorFirmLedgerRecord, OperatorFirmLedgerFailure> {
    return Effect.tryPromise({
      try: () => this.read(input),
      catch: (cause) => cause instanceof OperatorFirmNotFound || cause instanceof AuctionLedgerWindowInvalid
        ? cause
        : new ProcurementDependencyUnavailable(cause),
    });
  }

  private async read(input: {
    readonly supplierPartyId: bigint;
    readonly fromMonth: KstMonth;
    readonly throughMonth: KstMonth;
    readonly skipFormula?: boolean;
  }): Promise<OperatorFirmLedgerRecord> {
    const span = kstMonthSpan(input.fromMonth, input.throughMonth);
    if (span < 1 || span > MAX_AUCTION_LEDGER_MONTHS) throw new AuctionLedgerWindowInvalid(input.fromMonth, input.throughMonth);
    // 요청당 한 번 읽는다. 창의 끝과 "이미 개찰한 회차" 판정이 같은 시각을 쓴다(AGENTS 17).
    const asOf = this.clock.now();
    const range = {
      openedFrom: monthStart(input.fromMonth),
      openedBefore: earlier(monthStart(shiftKstMonth(input.throughMonth, 1)), asOf),
    };
    // 업체 확인을 사실 조회보다 먼저 한다. 없는 업체를 빈 장부로 내면 "넣은 공고 없음"과 구분되지 않는다.
    const firm = await this.firms.identify(input.supplierPartyId);
    if (firm === null) throw new OperatorFirmNotFound(input.supplierPartyId);
    const read = await this.snapshot.run(async (handle) => {
      const roundSummaryBuildId = (await this.reader.roundSummaryBasis(handle))?.buildId ?? null;
      if (roundSummaryBuildId === null) return { roundSummaryBuildId, facts: [] as const };
      const facts = await this.reader.findBySupplier(handle, { ...range, supplierPartyId: input.supplierPartyId });
      return { roundSummaryBuildId, facts };
    });
    const valued = read.facts.filter((fact) => fact.floorRate === LEARNED_PICK_FLOOR_RATE);
    // 값 읽기가 실패하면 503이다. "계산 전"으로 삼키면 값이 있는 공고를 없다고 말한다(AGENTS 3).
    const learned = valued.length === 0
      ? { valueBuild: null, byAuction: new Map() }
      : await this.learned.read({ supplierPartyId: input.supplierPartyId, auctionAttemptIds: valued.map((fact) => fact.auctionAttemptId) });
    const learnedRows = new Map(valued.flatMap((fact) => {
      const value = learnedValueOf(fact, learned.byAuction.get(fact.auctionAttemptId));
      return value === null ? [] : [[fact.auctionAttemptId, value] as const];
    }));
    const decisions = input.skipFormula === true
      ? new Map<KstMonth, MarketPickDecision>()
      : await this.formulaDecisions(input.supplierPartyId, valued.filter((fact) => !learnedRows.has(fact.auctionAttemptId)));
    const rows = read.facts.flatMap((fact): OperatorFirmLedgerRowRecord[] => {
      const facts = ledgerRowFacts(fact);
      // `findBySupplier`는 이 업체가 명단에 줄을 낸 회차만 낸다. 넣은 값이 없는 줄이 오면 장부에 넣지 않는다.
      if (facts.own === null) return [];
      const value = learnedRows.get(fact.auctionAttemptId);
      const eatbid: OperatorFirmLedgerEatbid = value !== undefined
        ? { state: "value", kind: "learned", value: value.value, version: value.modelVersion }
        : formulaValueOf(fact, decisions.get(kstMonthOf(fact.openedAt))) ?? { state: "none", reason: "not-computed" };
      return [{ ...facts, own: facts.own, eatbid }];
    });
    return {
      asOf,
      calculationVersion: AUCTION_LEDGER_CALCULATION_VERSION,
      window: { fromMonth: input.fromMonth, throughMonth: input.throughMonth },
      roundSummaryBuildId: read.roundSummaryBuildId,
      learnedValueBuild: learnedRows.size === 0 ? null : learned.valueBuild,
      firm,
      rows,
    };
  }

  /**
   * 개찰 달마다 한 번 고른다. 맞춤은 (업체, 달)의 함수라 공고마다 고르면 같은 답을 수백 번 계산한다. 시장 읽기가 실패한 달은 결정이
   * `market-data-unavailable`로 닫혀 그 달 줄이 계산 전이 된다 — 계산식 값은 학습 값이 없는 줄의 덧붙임이라 화면 전체를 실패로 만들지
   * 않는다.
   */
  private async formulaDecisions(
    supplierPartyId: bigint,
    facts: readonly AuctionLedgerFactRecord[],
  ): Promise<ReadonlyMap<KstMonth, MarketPickDecision>> {
    const months = [...new Set(facts.map((fact) => kstMonthOf(fact.openedAt)))];
    const decided = await Promise.all(months.map(async (month) =>
      [month, await this.decideMarketPick.decide({ supplierPartyId, month })] as const));
    return new Map(decided);
  }
}
