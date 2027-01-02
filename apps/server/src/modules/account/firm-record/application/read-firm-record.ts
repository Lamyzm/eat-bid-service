/** @module 책임: 링크 값 하나로 업체의 투찰 기록 한 장을 한 스냅숏에서 모으는 use case를 소유한다(ADR 0163). */
import type { Clock } from "@eatbid/domain";
import { maxFirmRecordNextRanks } from "@eatbid/contracts";
import { Effect } from "effect";

import type { TransactionHandle, UnitOfWork } from "../../../../platform/database/unit-of-work";
import { kstMonth, type KstMonth } from "../../../procurement/domain/kst-month";
import type { FirmPeriodBuildRecord, FirmPeriodReader, NextRankRecord } from "../../../procurement/shared/firm-period/application/firm-period-reader";
import type { FirmMonthCounts } from "../../../procurement/shared/firm-period/domain/firm-month-counts";
import type { FirmPeriodTotals } from "../../../procurement/shared/firm-period/domain/firm-period-totals";
import type { FirmValueComparison, FirmValueComparisonReader } from "../../shared/firm-value-comparison/application/firm-value-comparison-reader";
import { comparisonWithin, type RecordComparison } from "../domain/record-comparison";
import { everyMonth } from "../domain/record-months";
import { firmRecordFailure, FirmRecordLinkClosed, type FirmRecordFailure } from "./firm-record-failures";
import type { FirmRecordLinkStore } from "./firm-record-link-store";
import type { RecordHolder, RecordHolderReader } from "./record-holder-reader";

/** 결과가 정해진 공고가 있는 업체의 기록이다. */
export interface RecordedNotices extends Pick<FirmPeriodBuildRecord, "fromKst" | "throughKst"> {
  readonly totals: FirmPeriodTotals;
  /** 기간의 모든 달이다. */
  readonly months: readonly FirmMonthCounts[];
  readonly nextRanks: readonly NextRankRecord[];
  readonly comparison: RecordComparison;
}

export interface FirmRecord {
  readonly holder: RecordHolder;
  /** 기간에 결과가 정해진 공고가 없으면 null이다. */
  readonly recorded: RecordedNotices | null;
}

export class ReadFirmRecord {
  constructor(
    private readonly snapshot: UnitOfWork,
    private readonly links: FirmRecordLinkStore,
    private readonly periods: FirmPeriodReader,
    private readonly holders: RecordHolderReader,
    private readonly comparisons: FirmValueComparisonReader,
    private readonly clock: Clock,
  ) {}

  read(token: string): Effect.Effect<FirmRecord, FirmRecordFailure> {
    return Effect.tryPromise({
      try: () => this.snapshot.run(async (transaction) => {
        const supplierPartyId = await this.links.openedFirm(transaction, token, this.clock.now());
        if (supplierPartyId === null) throw new FirmRecordLinkClosed();
        return {
          holder: await this.holders.holder(transaction, supplierPartyId),
          recorded: await this.recordedNotices(transaction, supplierPartyId),
        };
      }),
      catch: firmRecordFailure,
    });
  }

  private async recordedNotices(transaction: TransactionHandle, supplierPartyId: bigint): Promise<RecordedNotices | null> {
    const build = await this.periods.readBuild(transaction, [supplierPartyId]);
    const [totals] = build?.firms ?? [];
    if (build === null || totals === undefined) return null;
    const { fromKst, throughKst } = build;
    const period = { from: kstMonth(fromKst.slice(0, 7)), through: kstMonth(throughKst.slice(0, 7)) };
    return {
      fromKst,
      throughKst,
      totals,
      months: everyMonth(await this.periods.monthCounts(transaction, supplierPartyId, build), period),
      nextRanks: totals.nextRankCount === 0
        ? []
        : differentAmountsFirst(await this.periods.nextRanks(transaction, supplierPartyId, build, Math.min(totals.nextRankCount, maxFirmRecordNextRanks))),
      comparison: comparisonOf(await this.comparisons.firm(transaction, supplierPartyId), period),
    };
  }
}

/** 낙찰 업체와 같은 금액을 넣었거나 금액을 모르는 공고는 얼마 차이로 놓쳤는지를 말하지 못해 뒤에 둔다. 나머지 차례는 그대로다. */
function differentAmountsFirst(notices: readonly NextRankRecord[]): readonly NextRankRecord[] {
  const tells = ({ amounts }: NextRankRecord): boolean => amounts !== null && amounts.own.amount !== amounts.awarded.amount;
  return [...notices.filter(tells), ...notices.filter((notice) => !tells(notice))];
}

function comparisonOf(comparison: FirmValueComparison, period: { readonly from: KstMonth; readonly through: KstMonth }): RecordComparison {
  if (comparison.status !== "compared") return { status: comparison.status };
  return comparisonWithin(
    comparison.months.map((month) => ({
      month: kstMonth(month.month),
      comparedBidCount: month.comparedBidCount,
      actualAwardCount: month.actualAwardCount,
      eatbidAwardCount: month.replayAwardCount,
    })),
    period,
  );
}
