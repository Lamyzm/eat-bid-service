/**
 * @module 책임: 최근 1년의 개찰일 목록(`listOpeningDays`)이 덮는 기간과, 날짜마다 시도별 공고 수를 묶는 조립을 소유한다(ADR 0134 결정 3).
 */
import { openingDayListSpanDays } from "@eatbid/contracts";
import type { Clock, Temporal } from "@eatbid/domain";
import { Effect } from "effect";

import type { UnitOfWork } from "../../../../platform/database/unit-of-work";
import type { AuctionLedgerWindow } from "../../application/auction-ledger-reader";
import { ProcurementDependencyUnavailable } from "../../application/failures";
import { kstDateOf, kstDayAfter, kstDayStart, shiftKstDate, type KstDate } from "../../domain/kst-day";
import { latestPublishedOpening } from "../../shared/roster-publication/application/roster-publication";
import { OPENING_DAY_CALCULATION_VERSION } from "./get-opening-day";
import type { OpeningDayListFactsRecord, OpeningDayListReader, OpeningDaySidoCountRecord } from "./opening-day-list-reader";
import { bySidoCount } from "./sido-order";

export interface OpeningDayListWindowRecord extends AuctionLedgerWindow {
  readonly from: KstDate;
  readonly to: KstDate;
}

/** 오늘(KST)이 마지막 날이다. 오늘 아침에 달력을 열어도 오늘 칸이 있다. */
export function openingDayListWindow(asOf: Temporal.Instant): OpeningDayListWindowRecord {
  const to = kstDateOf(asOf);
  const from = shiftKstDate(to, 1 - openingDayListSpanDays);
  return { from, to, openedFrom: kstDayStart(from), openedBefore: kstDayAfter(to) };
}

export interface OpeningDayListDayRecord<Count extends OpeningDaySidoCountRecord = OpeningDaySidoCountRecord> {
  readonly day: KstDate;
  readonly total: number;
  readonly sidos: readonly Count[];
}

/** 이른 날부터 놓고, 하루 안의 시도는 하루 응답과 같은 순서로 놓는다. */
export function openingDaysOf<Count extends OpeningDaySidoCountRecord>(counts: readonly Count[]): readonly OpeningDayListDayRecord<Count>[] {
  const byDay = new Map<KstDate, { total: number; readonly sidos: Count[] }>();
  for (const count of counts) {
    const day = byDay.get(count.day) ?? { total: 0, sidos: [] };
    day.total += count.count;
    day.sidos.push(count);
    byDay.set(count.day, day);
  }
  return [...byDay]
    .map(([day, { total, sidos }]) => ({ day, total, sidos: sidos.sort(bySidoCount) }))
    .sort((left, right) => (left.day < right.day ? -1 : 1));
}

export interface OpeningDayListRecord extends Pick<OpeningDayListFactsRecord, "lineage" | "regions"> {
  readonly asOf: Temporal.Instant;
  readonly calculationVersion: string;
  readonly from: KstDate;
  readonly to: KstDate;
  readonly days: readonly OpeningDayListDayRecord<OpeningDayListFactsRecord["counts"][number]>[];
}

export class ListOpeningDays {
  constructor(
    private readonly snapshot: UnitOfWork,
    private readonly reader: OpeningDayListReader,
    private readonly clock: Clock,
  ) {}

  execute(): Effect.Effect<OpeningDayListRecord, ProcurementDependencyUnavailable> {
    return Effect.tryPromise({ try: () => this.read(), catch: (cause) => new ProcurementDependencyUnavailable(cause) });
  }

  private async read(): Promise<OpeningDayListRecord> {
    const asOf = this.clock.now();
    const { from, to, openedFrom, openedBefore } = openingDayListWindow(asOf);
    const facts = await this.snapshot.run((handle) =>
      this.reader.list(handle, { openedFrom, openedBefore, publishedThrough: latestPublishedOpening(asOf) }));
    return {
      asOf,
      calculationVersion: OPENING_DAY_CALCULATION_VERSION,
      from,
      to,
      lineage: facts.lineage,
      regions: facts.regions,
      days: openingDaysOf(facts.counts),
    };
  }
}
