/** @module 책임: 읽은 오늘 수집을 공개 응답 `IntakeTodayV1Response`로 옮기는 presenter다(ADR 0045, 05 §5.5). */
import {
  CODE_SCHEME_NAMES,
  moneyCodec,
  type IntakeTodayNoticeRow,
  type IntakeTodayResultRow,
  type IntakeTodayV1Response,
} from "@eatbid/contracts";
import { z } from "zod";

import {
  baseRelativeBidRateWire,
  bidRateWire,
  bigintText,
  codeReferenceWire,
  instantText,
  martBuildLineageWire,
} from "../../../../platform/http/wire";
import { INTAKE_TODAY_CALCULATION_VERSION, type IntakeToday } from "../../application/intake-today";
import type { IntakeTodayNoticeRecord, IntakeTodayResultRecord, IntakeTodayRowRecord } from "../../application/intake-today-reader";

function rowBase(record: IntakeTodayRowRecord, includeItem: boolean) {
  return {
    auctionAttemptId: bigintText(record.auctionAttemptId),
    runId: record.runId,
    runRowCount: record.runRowCount,
    arrivedAt: instantText(record.arrivedAt),
    organization: record.organization === null
      ? null
      : { organizationId: bigintText(record.organization.organizationId), label: record.organization.label },
    title: record.title,
    displayBidNo: record.displayBidNo,
    region: { sido: codeReferenceWire(record.sido), sigungu: codeReferenceWire(record.sigungu) },
    baseAmount: record.baseAmount === null ? null : z.encode(moneyCodec, record.baseAmount),
    floorRate: bidRateWire(record.floorRate),
    ...(includeItem ? { itemLabel: record.itemLabel } : {}),
  };
}

function noticeRow(record: IntakeTodayNoticeRecord, includeItem: boolean): IntakeTodayNoticeRow {
  return { ...rowBase(record, includeItem), closesAt: instantText(record.closesAt), opensAt: instantText(record.opensAt) };
}

function resultRow(record: IntakeTodayResultRecord, includeItem: boolean): IntakeTodayResultRow {
  return {
    ...rowBase(record, includeItem),
    openedAt: instantText(record.openedAt),
    winner: record.winner === null
      ? null
      : { supplierPartyId: bigintText(record.winner.supplierPartyId), label: record.winner.label },
    awardedBidRate: baseRelativeBidRateWire(record.awardedBidRate),
    listCount: record.listCount,
  };
}

export function toIntakeTodayResponse(
  today: IntakeToday,
  // 품목은 `include=item`을 보낸 요청에만 싣는다 — 옛 web이 모르는 key를 받지 않는다(time-and-value-contracts §7).
  includeItem = false,
): IntakeTodayV1Response {
  const base = {
    runs: today.overview.runs.map((run) => ({
      runId: run.runId,
      kind: run.reconcile ? "reconcile" as const : "poll" as const,
      startedAt: instantText(run.startedAt),
      endedAt: instantText(run.endedAt),
      count: run.count,
    })),
    bySido: {
      sidos: today.overview.sidos.map((entry) => ({
        sido: codeReferenceWire(entry.sido),
        shapeKeys: [...entry.shapeKeys],
        count: entry.count,
      })),
      unknownRegionCount: today.overview.unknownRegionCount,
    },
    nextCursor: bigintText(today.nextCursor),
    meta: {
      asOf: instantText(today.asOf),
      day: today.day,
      lineage: martBuildLineageWire(today.lineage),
      calculationVersion: INTAKE_TODAY_CALCULATION_VERSION,
      sampleCount: today.overview.sampleCount,
      // 거름 기준은 참가제한지역 거름을 보낸 요청에만 싣는다 — 옛 web이 모르는 key를 받지 않는다(time-and-value-contracts §7).
      ...(today.overview.eligibility === null
        ? {}
        : {
          eligibility: {
            scheme: CODE_SCHEME_NAMES.eligibilityArea,
            areaCount: today.overview.eligibility.areaCount,
            unobservedCount: today.overview.eligibility.unobservedCount,
          },
        }),
    },
  };
  // 줄 갈래는 요청 갈래 하나다. reader가 갈래마다 다른 mart를 읽으므로 다른 갈래 줄이 섞이면 adapter 결함이다.
  const notices = (rows: readonly IntakeTodayRowRecord[]) => rows.map((row) => {
    if (row.kind !== "notices") throw new TypeError("Today intake notices page carried a result row");
    return noticeRow(row, includeItem);
  });
  const results = (rows: readonly IntakeTodayRowRecord[]) => rows.map((row) => {
    if (row.kind !== "results") throw new TypeError("Today intake results page carried a notice row");
    return resultRow(row, includeItem);
  });
  // 덧붙인 칸은 물은 요청에만 싣는다 — 옛 web이 모르는 key를 받지 않는다(time-and-value-contracts §7).
  if (today.kind === "notices") {
    return {
      ...base,
      kind: "notices",
      rows: notices(today.rows),
      ...(today.recent === undefined
        ? {}
        : { recent: { total: today.recent.total, rows: notices(today.recent.rows), lastNoticeDay: today.recent.lastNoticeDay } }),
      ...(today.itemCounts === undefined
        ? {}
        : { itemCounts: { items: today.itemCounts.items.map((entry) => ({ ...entry })), unknownItemCount: today.itemCounts.unknownItemCount } }),
    };
  }
  return {
    ...base,
    kind: "results",
    rows: results(today.rows),
    ...(today.recent === undefined ? {} : { recent: { total: today.recent.total, rows: results(today.recent.rows) } }),
    ...(today.winners === undefined
      ? {}
      : {
        winners: {
          results: today.winners.results,
          awarded: today.winners.awarded,
          top: today.winners.top.map((entry) => ({
            rank: entry.rank,
            supplierPartyId: bigintText(entry.supplierPartyId),
            name: entry.label,
            auctionCount: entry.auctionCount,
          })),
        },
      }),
  };
}
