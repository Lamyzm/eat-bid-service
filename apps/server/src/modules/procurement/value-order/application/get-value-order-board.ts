/** @module 책임: 한 달의 값 배정을 사업장마다와 지역마다 받은 순서·저장한 기대·실제 낙찰로 모으는 use case를 소유한다(#1395). */
import type { Clock, Temporal } from "@eatbid/domain";
import { Effect } from "effect";

import type { UnitOfWork } from "../../../../platform/database/unit-of-work";
import type { OperatorCustomerNameRecord } from "../../../account/application/operator-customer-reader";
import type { OperatorTaskReader } from "../../../account/application/operator-task-reader";
import type { EligibilityAreaRecord } from "../../application/area-analysis-reader";
import { ProcurementDependencyUnavailable } from "../../application/failures";
import { kstMonthOf, type KstMonth } from "../../domain/kst-month";
import { groupedBy } from "../domain/grouped";
import { expectationOf, orderCountsOf, type ExpectationSummary, type OrderCounts } from "../domain/value-order-tally";
import { compareIds, readValueOrderMonth, unique, type ValueOrderAssigned, type ValueOrderMonth, type ValueOrderNoticeGroup } from "./value-order-month";
import type { ValueOrderBusinessRecord, ValueOrderReader, ValueOrderRoundRecord } from "./value-order-reader";
import { readValueOrderRounds, valueOrderOutcomeOf } from "./value-order-results";

export interface ValueOrderCustomerRecord {
  readonly workspaceId: bigint;
  readonly name: OperatorCustomerNameRecord;
}

export interface ValueOrderBusinessRow {
  readonly business: ValueOrderBusinessRecord;
  readonly customer: ValueOrderCustomerRecord;
  readonly mainArea: EligibilityAreaRecord | null;
  readonly otherAreaCount: number;
  readonly noticeCount: number;
  readonly orders: OrderCounts;
  readonly expectation: ExpectationSummary;
  readonly wonCount: number;
}

export interface ValueOrderAreaRow {
  readonly area: EligibilityAreaRecord | null;
  readonly businessCount: number;
  readonly noticeCount: number;
  readonly assignmentCount: number;
  readonly maxBusinessesPerNotice: number;
  readonly orders: OrderCounts;
  readonly expectation: ExpectationSummary;
  readonly multipleCustomerAuctionCount: number;
}

export interface ValueOrderBoardRecord {
  readonly asOf: Temporal.Instant;
  readonly month: KstMonth;
  readonly firstMonth: KstMonth | null;
  readonly ruleVersions: readonly string[];
  readonly summary: {
    readonly noticeCount: number;
    readonly multipleBusinessNoticeCount: number;
    readonly mostOftenLater: { readonly business: ValueOrderBusinessRecord; readonly noticeCount: number; readonly laterCount: number } | null;
  };
  readonly businesses: readonly ValueOrderBusinessRow[];
  readonly areas: readonly ValueOrderAreaRow[];
}

export class GetValueOrderBoard {
  constructor(
    private readonly snapshot: UnitOfWork,
    private readonly reader: ValueOrderReader,
    private readonly customers: Pick<OperatorTaskReader, "describeCustomers">,
    private readonly clock: Clock,
  ) {}

  execute(input: { readonly month: KstMonth | null; readonly areaId: bigint | null }): Effect.Effect<ValueOrderBoardRecord, ProcurementDependencyUnavailable> {
    return Effect.tryPromise({ try: () => this.read(input), catch: (cause) => new ProcurementDependencyUnavailable(cause) });
  }

  private async read(input: { readonly month: KstMonth | null; readonly areaId: bigint | null }): Promise<ValueOrderBoardRecord> {
    const asOf = this.clock.now();
    const month = input.month ?? kstMonthOf(asOf);
    const { firstAssignedAt, found, rounds } = await this.snapshot.run(async (handle) => {
      const read = await readValueOrderMonth(this.reader, handle, month);
      return {
        firstAssignedAt: await this.reader.firstAssignedAt(handle),
        found: read,
        rounds: await readValueOrderRounds(this.reader, handle, { notices: read.notices, businesses: read.businesses, openedFrom: read.from, asOf }),
      };
    });
    const names = await this.customers.describeCustomers(unique(found.notices.map((notice) => notice.workspaceId)));
    const customerOf = (workspaceId: bigint): ValueOrderCustomerRecord => ({ workspaceId, name: names.get(workspaceId)?.name ?? { kind: "unnamed" } });
    const { areaId } = input;
    const chosen = areaId === null ? found.notices : found.notices.filter((notice) => notice.areaIds.includes(areaId));
    return {
      asOf,
      month,
      firstMonth: firstAssignedAt === null ? null : kstMonthOf(firstAssignedAt),
      ruleVersions: [...new Set(found.notices.flatMap((notice) => notice.assigned.map((entry) => entry.line.ruleVersion)))].sort(),
      summary: {
        noticeCount: found.notices.length,
        multipleBusinessNoticeCount: found.notices.filter((notice) => notice.assigned.length > 1).length,
        mostOftenLater: mostOftenLaterOf(found),
      },
      businesses: businessRowsOf(chosen, found, wonNoticesOf(found, rounds, asOf), customerOf),
      areas: areaRowsOf(found),
    };
  }
}

interface Received {
  readonly notice: ValueOrderNoticeGroup;
  readonly entry: ValueOrderAssigned;
}

function receivedByBusiness(notices: readonly ValueOrderNoticeGroup[]): ReadonlyMap<bigint, readonly Received[]> {
  return groupedBy(notices.flatMap((notice) => notice.assigned.map((entry) => ({ notice, entry }))), ({ entry }) => entry.line.registeredBusinessId);
}

/** 비율이 같으면 건수가 많은 곳, 그것도 같으면 먼저 등록한 곳이다. */
function mostOftenLaterOf(month: ValueOrderMonth): ValueOrderBoardRecord["summary"]["mostOftenLater"] {
  const ranked = [...receivedByBusiness(month.notices)].flatMap(([businessId, received]) => {
    const business = month.businesses.get(businessId);
    const laterCount = received.filter(({ entry }) => entry.line.sequence > 1).length;
    return business === undefined || laterCount === 0 ? [] : [{ business, noticeCount: received.length, laterCount }];
  }).sort((left, right) => right.laterCount * left.noticeCount - left.laterCount * right.noticeCount
    || right.laterCount - left.laterCount || compareIds(left.business.registeredBusinessId, right.business.registeredBusinessId));
  return ranked[0] ?? null;
}

/** 낙찰받은 사업장 id마다 그 공고 묶음이다. 집계의 실제 낙찰은 공고 목록과 같은 판정으로 센다. */
function wonNoticesOf(month: ValueOrderMonth, rounds: ReadonlyMap<bigint, ValueOrderRoundRecord>, asOf: Temporal.Instant): ReadonlyMap<ValueOrderNoticeGroup, bigint> {
  return new Map(month.notices.flatMap((notice) => {
    const round = rounds.get(notice.auctionAttemptId);
    if (round === undefined) return [];
    const { notice: result } = valueOrderOutcomeOf({ notice, openedAt: round.round.openedAt, round, businesses: month.businesses, asOf });
    return result.state === "won" ? [[notice, result.registeredBusinessId] as const] : [];
  }));
}

/** 첫 번째였을 때보다 기대가 많이 준 사업장부터다. 견줄 수 없는 사업장은 뒤에 둔다. */
function businessRowsOf(
  notices: readonly ValueOrderNoticeGroup[],
  month: ValueOrderMonth,
  won: ReadonlyMap<ValueOrderNoticeGroup, bigint>,
  customerOf: (workspaceId: bigint) => ValueOrderCustomerRecord,
): readonly ValueOrderBusinessRow[] {
  return [...receivedByBusiness(notices)].flatMap(([businessId, received]): ValueOrderBusinessRow[] => {
    const business = month.businesses.get(businessId);
    if (business === undefined) return [];
    const lines = received.map(({ entry }) => entry.line);
    const main = month.mainAreas.get(businessId);
    return [{
      business,
      customer: customerOf(received[0]!.notice.workspaceId),
      mainArea: main?.area ?? null,
      otherAreaCount: main?.otherCount ?? 0,
      noticeCount: received.length,
      orders: orderCountsOf(lines),
      expectation: expectationOf(lines),
      wonCount: received.filter(({ notice }) => won.get(notice) === businessId).length,
    }];
  }).sort((left, right) => (left.expectation.changePercent ?? Number.POSITIVE_INFINITY) - (right.expectation.changePercent ?? Number.POSITIVE_INFINITY)
    || right.noticeCount - left.noticeCount || compareIds(left.business.registeredBusinessId, right.business.registeredBusinessId));
}

/** 공고 하나가 지역 여럿이면 그 지역마다 센다. 지역을 관측하지 못한 공고는 null 줄로 맨 뒤에 둔다. */
function areaRowsOf(month: ValueOrderMonth): readonly ValueOrderAreaRow[] {
  const byArea = groupedBy(
    month.notices.flatMap((notice) => (notice.areaIds.length === 0 ? [null] : notice.areaIds).map((areaId) => ({ areaId, notice }))),
    (entry) => entry.areaId,
  );
  return [...byArea].map(([areaId, entries]): ValueOrderAreaRow => {
    const notices = entries.map((entry) => entry.notice);
    const lines = notices.flatMap((notice) => notice.assigned.map((entry) => entry.line));
    const customers = groupedBy(notices, (notice) => notice.auctionAttemptId);
    return {
      area: areaId === null ? null : month.areas.get(areaId) ?? null,
      businessCount: new Set(lines.map((line) => line.registeredBusinessId)).size,
      noticeCount: notices.length,
      assignmentCount: lines.length,
      maxBusinessesPerNotice: Math.max(...notices.map((notice) => notice.assigned.length)),
      orders: orderCountsOf(lines),
      expectation: expectationOf(lines),
      multipleCustomerAuctionCount: [...customers.values()].filter((group) => group.length > 1).length,
    };
  }).sort((left, right) => Number(left.area === null) - Number(right.area === null)
    || right.noticeCount - left.noticeCount || (left.area?.code ?? "").localeCompare(right.area?.code ?? ""));
}
