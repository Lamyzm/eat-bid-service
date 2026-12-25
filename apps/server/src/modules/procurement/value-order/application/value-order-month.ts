/**
 * @module 책임: 한 달의 배정 줄을 고객과 공고의 짝마다 묶고, 정정된 기초금액의 줄을 사업장마다 하나로 모으고, 사업장과 지역을 붙이는 읽기를 소유한다(#1395).
 *
 * 집계와 공고 목록이 이 한 길로 읽어야 세 탭의 건수가 같은 배정에서 나온다.
 */
import { Temporal, type Money } from "@eatbid/domain";

import type { TransactionHandle } from "../../../../platform/database/unit-of-work";
import type { EligibilityAreaRecord } from "../../application/area-analysis-reader";
import { kstMonthStart, shiftKstMonth, type KstMonth } from "../../domain/kst-month";
import { groupedBy } from "../domain/grouped";
import { mainAreaOf } from "../domain/value-order-tally";
import type { ValueOrderBusinessRecord, ValueOrderLineRecord, ValueOrderReader } from "./value-order-reader";

/** 사업장 하나가 공고 하나에서 받은 값이다. */
export interface ValueOrderAssigned {
  /** 마지막 기초금액으로 받은 줄이다. 순서·값·기대는 이 줄의 것이다. */
  readonly line: ValueOrderLineRecord;
  readonly firstAssignedAt: Temporal.Instant;
  readonly earlierAmounts: readonly Money[];
}

/** 고객과 공고의 짝이다. 화면의 공고 한 건이다. */
export interface ValueOrderNoticeGroup {
  readonly workspaceId: bigint;
  readonly auctionAttemptId: bigint;
  readonly firstAssignedAt: Temporal.Instant;
  /** 받은 순서대로다. */
  readonly assigned: readonly ValueOrderAssigned[];
  readonly areaIds: readonly bigint[];
}

export interface ValueOrderMonth {
  readonly from: Temporal.Instant;
  /** 첫 배정이 최근인 순이다. */
  readonly notices: readonly ValueOrderNoticeGroup[];
  readonly areas: ReadonlyMap<bigint, EligibilityAreaRecord>;
  readonly businesses: ReadonlyMap<bigint, ValueOrderBusinessRecord>;
  /** 지역으로 좁히지 않은 이 달에서 사업장마다 가장 많이 받은 지역이다. */
  readonly mainAreas: ReadonlyMap<bigint, { readonly area: EligibilityAreaRecord; readonly otherCount: number }>;
}

export async function readValueOrderMonth(reader: ValueOrderReader, snapshot: TransactionHandle, month: KstMonth): Promise<ValueOrderMonth> {
  const from = kstMonthStart(month);
  const stored = await reader.lines(snapshot, { from, before: kstMonthStart(shiftKstMonth(month, 1)) });
  const [noticeAreas, businesses] = await Promise.all([
    reader.areas(snapshot, unique(stored.map((line) => line.auctionAttemptId))),
    reader.businesses(snapshot, unique(stored.map((line) => line.registeredBusinessId))),
  ]);
  const lines = underLatestRegistration(stored, businesses);
  const areas = new Map([...noticeAreas.values()].flat().map((area) => [area.codeValueId, area]));
  const notices = noticeGroupsOf(lines, noticeAreas);
  return { from, notices, areas, businesses, mainAreas: mainAreasOf(notices, areas) };
}

/**
 * 고객이 같은 사업자번호를 뺐다가 다시 등록하면 등록 번호가 새로 붙는다. 배정은 사업자번호로 같은 사업장을 찾으므로(`plan-auction-assignments.ts`)
 * 여기서도 마지막 등록 하나로 모은다. 모으지 않으면 한 사업장이 두 줄이 되고 혼자 연 공고가 두 곳이 연 공고로 세어진다.
 */
function underLatestRegistration(
  lines: readonly ValueOrderLineRecord[],
  businesses: ReadonlyMap<bigint, ValueOrderBusinessRecord>,
): readonly ValueOrderLineRecord[] {
  const keyOf = (line: ValueOrderLineRecord) => `${line.workspaceId}:${businesses.get(line.registeredBusinessId)?.businessNumber ?? line.registeredBusinessId}`;
  const latest = new Map([...groupedBy(lines, keyOf)].map(([key, group]) => [
    key, group.map((line) => line.registeredBusinessId).reduce((left, right) => (left > right ? left : right)),
  ]));
  return lines.map((line) => ({ ...line, registeredBusinessId: latest.get(keyOf(line)) ?? line.registeredBusinessId }));
}

export function noticeGroupsOf(
  lines: readonly ValueOrderLineRecord[],
  noticeAreas: ReadonlyMap<bigint, readonly EligibilityAreaRecord[]>,
): readonly ValueOrderNoticeGroup[] {
  const groups = [...groupedBy(lines, (line) => `${line.workspaceId}:${line.auctionAttemptId}`).values()];
  return groups.map((group): ValueOrderNoticeGroup => {
    const { workspaceId, auctionAttemptId } = group[0];
    const assigned = [...groupedBy(group, (line) => line.registeredBusinessId).values()].map(assignedOf)
      .sort((left, right) => left.line.sequence - right.line.sequence || Temporal.Instant.compare(left.firstAssignedAt, right.firstAssignedAt));
    return {
      workspaceId,
      auctionAttemptId,
      firstAssignedAt: assigned.map((entry) => entry.firstAssignedAt).reduce(earlier),
      assigned,
      areaIds: (noticeAreas.get(auctionAttemptId) ?? []).map((area) => area.codeValueId),
    };
  }).sort((left, right) => Temporal.Instant.compare(right.firstAssignedAt, left.firstAssignedAt)
    || compareIds(right.auctionAttemptId, left.auctionAttemptId) || compareIds(left.workspaceId, right.workspaceId));
}

function assignedOf(lines: readonly ValueOrderLineRecord[]): ValueOrderAssigned {
  const ordered = [...lines].sort((left, right) => Temporal.Instant.compare(left.assignedAt, right.assignedAt));
  return {
    line: ordered.at(-1)!,
    firstAssignedAt: ordered[0]!.assignedAt,
    earlierAmounts: ordered.slice(0, -1).map((line) => line.amount),
  };
}

function mainAreasOf(notices: readonly ValueOrderNoticeGroup[], areas: ReadonlyMap<bigint, EligibilityAreaRecord>): ValueOrderMonth["mainAreas"] {
  const received = groupedBy(notices.flatMap((notice) => notice.assigned.map((entry) => ({ businessId: entry.line.registeredBusinessId, notice }))), (entry) => entry.businessId);
  return new Map([...received].flatMap(([businessId, entries]) => {
    const main = mainAreaOf(entries.map((entry) => entry.notice.areaIds));
    const area = main === null ? undefined : areas.get(main.areaId);
    return main === null || area === undefined ? [] : [[businessId, { area, otherCount: main.otherCount }] as const];
  }));
}

export function unique(ids: readonly bigint[]): readonly bigint[] {
  return [...new Set(ids)];
}

export function compareIds(left: bigint, right: bigint): number {
  return left < right ? -1 : left > right ? 1 : 0;
}

function earlier(left: Temporal.Instant, right: Temporal.Instant): Temporal.Instant {
  return Temporal.Instant.compare(left, right) <= 0 ? left : right;
}
