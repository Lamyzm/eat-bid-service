/** @module 책임: 한 달 동안 값이 나간 공고를 조건으로 좁혀 쪽으로 자르고, 사업장마다의 값·기대와 실제 투찰 결과를 붙이는 use case를 소유한다(#1395). */
import type { Clock, Money, Temporal } from "@eatbid/domain";
import { Effect } from "effect";

import type { UnitOfWork } from "../../../../platform/database/unit-of-work";
import type { OperatorTaskReader } from "../../../account/application/operator-task-reader";
import type { EligibilityAreaRecord } from "../../application/area-analysis-reader";
import type { LedgerValue } from "../../application/auction-ledger-row";
import { ProcurementDependencyUnavailable } from "../../application/failures";
import { kstMonthOf, type KstMonth } from "../../domain/kst-month";
import { changePercentOf, winRatioText } from "../domain/value-order-tally";
import type { ValueOrderCustomerRecord } from "./get-value-order-board";
import { readValueOrderMonth, unique, type ValueOrderAssigned, type ValueOrderMonth, type ValueOrderNoticeGroup } from "./value-order-month";
import type { ValueOrderBusinessRecord, ValueOrderNoticeHeadRecord, ValueOrderReader } from "./value-order-reader";
import {
  readValueOrderRounds,
  valueOrderOutcomeOf,
  type ValueOrderBid,
  type ValueOrderNoticeResult,
  type ValueOrderOutcome,
  type ValueOrderResult,
} from "./value-order-results";

export interface ValueOrderNoticesInput {
  readonly month: KstMonth | null;
  readonly areaId: bigint | null;
  readonly registeredBusinessId: bigint | null;
  readonly multipleOnly: boolean;
  readonly offset: number;
  readonly limit: number;
}

export interface ValueOrderAssignmentRow {
  readonly business: ValueOrderBusinessRecord;
  readonly mainArea: EligibilityAreaRecord | null;
  readonly sequence: number;
  readonly firstAssignedAt: Temporal.Instant;
  readonly value: LedgerValue;
  readonly earlierAmounts: readonly Money[];
  readonly expectedWinRatio: string | null;
  readonly firstExpectedWinRatio: string | null;
  readonly changePercent: number | null;
  readonly expectedRoundCount: number | null;
  readonly result: ValueOrderResult;
  readonly bid: ValueOrderBid | null;
}

export interface ValueOrderNoticeRow {
  readonly customer: ValueOrderCustomerRecord;
  readonly auctionAttemptId: bigint;
  readonly head: ValueOrderNoticeHeadRecord;
  readonly areas: readonly EligibilityAreaRecord[];
  readonly baseAmount: Money;
  readonly firstAssignedAt: Temporal.Instant;
  readonly largestChangePercent: number | null;
  readonly result: ValueOrderNoticeResult;
  readonly floor: LedgerValue | null;
  readonly assignments: readonly ValueOrderAssignmentRow[];
}

export interface ValueOrderNoticesRecord {
  readonly asOf: Temporal.Instant;
  readonly month: KstMonth;
  readonly total: number;
  readonly notices: readonly ValueOrderNoticeRow[];
}

/** 최신 개정본을 읽지 못한 공고다. 이름을 지어내지 않고 비운다. */
const UNKNOWN_HEAD: ValueOrderNoticeHeadRecord = { openedAt: null, organizationLabel: null, itemLabel: null };

export class ListValueOrderNotices {
  constructor(
    private readonly snapshot: UnitOfWork,
    private readonly reader: ValueOrderReader,
    private readonly customers: Pick<OperatorTaskReader, "describeCustomers">,
    private readonly clock: Clock,
  ) {}

  execute(input: ValueOrderNoticesInput): Effect.Effect<ValueOrderNoticesRecord, ProcurementDependencyUnavailable> {
    return Effect.tryPromise({ try: () => this.read(input), catch: (cause) => new ProcurementDependencyUnavailable(cause) });
  }

  private async read(input: ValueOrderNoticesInput): Promise<ValueOrderNoticesRecord> {
    const asOf = this.clock.now();
    const month = input.month ?? kstMonthOf(asOf);
    const { found, total, page, heads, rounds } = await this.snapshot.run(async (handle) => {
      const read = await readValueOrderMonth(this.reader, handle, month);
      const matched = read.notices.filter((notice) => matches(notice, input));
      const shown = matched.slice(input.offset, input.offset + input.limit);
      return {
        found: read,
        total: matched.length,
        page: shown,
        heads: await this.reader.heads(handle, unique(shown.map((notice) => notice.auctionAttemptId))),
        rounds: await readValueOrderRounds(this.reader, handle, { notices: shown, businesses: read.businesses, openedFrom: read.from, asOf }),
      };
    });
    const names = await this.customers.describeCustomers(unique(page.map((notice) => notice.workspaceId)));
    return {
      asOf,
      month,
      total,
      notices: page.map((notice) => {
        const head = heads.get(notice.auctionAttemptId) ?? UNKNOWN_HEAD;
        const round = rounds.get(notice.auctionAttemptId);
        return noticeRowOf(notice, found, head, {
          workspaceId: notice.workspaceId,
          name: names.get(notice.workspaceId)?.name ?? { kind: "unnamed" },
        }, valueOrderOutcomeOf({ notice, openedAt: round?.round.openedAt ?? head.openedAt, round, businesses: found.businesses, asOf }));
      }),
    };
  }
}

function matches(notice: ValueOrderNoticeGroup, input: ValueOrderNoticesInput): boolean {
  return (input.areaId === null || notice.areaIds.includes(input.areaId))
    && (input.registeredBusinessId === null || notice.assigned.some((entry) => entry.line.registeredBusinessId === input.registeredBusinessId))
    && (!input.multipleOnly || notice.assigned.length > 1);
}

function noticeRowOf(
  notice: ValueOrderNoticeGroup,
  month: ValueOrderMonth,
  head: ValueOrderNoticeHeadRecord,
  customer: ValueOrderCustomerRecord,
  outcome: ValueOrderOutcome,
): ValueOrderNoticeRow {
  const assignments = notice.assigned.flatMap((entry) => assignmentRowOf(entry, month, outcome));
  // 기초금액이 정정되면 앞서 받은 배수를 이어받아(ADR 0142 결정 6) 순번이 1이어도 차이가 있을 수 있다. 차이가 없는 첫 번째 줄만 뺀다.
  const compared = assignments.flatMap(({ sequence, changePercent }) => changePercent !== null && (sequence > 1 || changePercent !== 0) ? [changePercent] : []);
  return {
    customer,
    auctionAttemptId: notice.auctionAttemptId,
    head,
    areas: notice.areaIds.flatMap((id) => month.areas.get(id) ?? []),
    baseAmount: latestOf(notice.assigned).line.baseAmount,
    firstAssignedAt: notice.firstAssignedAt,
    largestChangePercent: compared.length === 0 ? null : Math.min(...compared),
    result: outcome.notice,
    floor: outcome.floor,
    assignments,
  };
}

/** 기초금액은 마지막에 배정한 줄의 것이다. 정정 뒤 다시 열지 않은 사업장의 줄에는 앞 금액이 남아 있다. */
function latestOf(assigned: readonly ValueOrderAssigned[]): ValueOrderAssigned {
  return assigned.reduce((latest, entry) => entry.line.assignedAt.epochNanoseconds > latest.line.assignedAt.epochNanoseconds ? entry : latest);
}

function assignmentRowOf({ line, firstAssignedAt, earlierAmounts }: ValueOrderAssigned, month: ValueOrderMonth, outcome: ValueOrderOutcome): ValueOrderAssignmentRow[] {
  const business = month.businesses.get(line.registeredBusinessId);
  if (business === undefined) return [];
  const { expected, firstExpected } = line;
  return [{
    business,
    mainArea: month.mainAreas.get(line.registeredBusinessId)?.area ?? null,
    sequence: line.sequence,
    firstAssignedAt,
    value: { rate: line.rate, amount: line.amount },
    earlierAmounts,
    expectedWinRatio: expected === null ? null : winRatioText(expected),
    firstExpectedWinRatio: firstExpected === null ? null : winRatioText(firstExpected),
    changePercent: expected === null || firstExpected === null ? null : changePercentOf(expected, firstExpected),
    expectedRoundCount: line.expectedRoundCount,
    ...(outcome.businesses.get(line.registeredBusinessId) ?? { result: "unknown", bid: null }),
  }];
}
