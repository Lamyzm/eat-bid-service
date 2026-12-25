/** @module 책임: 값 배정 순서 use case 결과를 공개 응답(한 달 집계, 공고 목록)으로 옮긴다(#1395). */
import {
  moneyCodec,
  type EligibilityArea,
  type OperatorValueOrderAssignment,
  type OperatorValueOrderBoardV1Response,
  type OperatorValueOrderNotice,
  type OperatorValueOrderNoticesV1Response,
} from "@eatbid/contracts";
import { z } from "zod";

import { bigintText, codeReferenceWire, instantText } from "../../../../../platform/http/wire";
import { valueWire } from "../../../presentation/http/auction-ledger.presenter";
import type { ValueOrderBoardRecord, ValueOrderCustomerRecord } from "../../application/get-value-order-board";
import type { ValueOrderAssignmentRow, ValueOrderNoticeRow, ValueOrderNoticesRecord } from "../../application/list-value-order-notices";
import type { ValueOrderBusinessRecord } from "../../application/value-order-reader";

function businessWire(record: ValueOrderBusinessRecord) {
  return {
    registeredBusinessId: bigintText(record.registeredBusinessId),
    businessNumber: record.businessNumber,
    label: record.supplier.kind === "linked" ? record.supplier.label : null,
  };
}

const customerWire = (record: ValueOrderCustomerRecord) => ({ workspaceId: bigintText(record.workspaceId), name: record.name });
const areaWire = (area: Parameters<typeof codeReferenceWire>[0]): EligibilityArea | null => codeReferenceWire(area);

export function toOperatorValueOrderBoardResponse(record: ValueOrderBoardRecord): OperatorValueOrderBoardV1Response {
  const { summary } = record;
  return {
    asOf: instantText(record.asOf),
    month: record.month,
    firstMonth: record.firstMonth,
    ruleVersions: [...record.ruleVersions],
    summary: {
      noticeCount: summary.noticeCount,
      multipleBusinessNoticeCount: summary.multipleBusinessNoticeCount,
      mostOftenLater: summary.mostOftenLater === null ? null : {
        ...businessWire(summary.mostOftenLater.business),
        noticeCount: summary.mostOftenLater.noticeCount,
        laterCount: summary.mostOftenLater.laterCount,
      },
    },
    businesses: record.businesses.map((row) => ({
      ...businessWire(row.business),
      customer: customerWire(row.customer),
      mainArea: areaWire(row.mainArea),
      otherAreaCount: row.otherAreaCount,
      noticeCount: row.noticeCount,
      orders: row.orders,
      expectation: row.expectation,
      wonCount: row.wonCount,
    })),
    areas: record.areas.map((row) => ({ ...row, area: areaWire(row.area) })),
  };
}

export function toOperatorValueOrderNoticesResponse(record: ValueOrderNoticesRecord): OperatorValueOrderNoticesV1Response {
  return { asOf: instantText(record.asOf), month: record.month, total: record.total, notices: record.notices.map(noticeWire) };
}

function noticeWire(row: ValueOrderNoticeRow): OperatorValueOrderNotice {
  return {
    customer: customerWire(row.customer),
    auctionAttemptId: bigintText(row.auctionAttemptId),
    organizationLabel: row.head.organizationLabel,
    itemLabel: row.head.itemLabel,
    areas: row.areas.map((area) => codeReferenceWire(area)),
    baseAmount: z.encode(moneyCodec, row.baseAmount),
    firstAssignedAt: instantText(row.firstAssignedAt),
    openedAt: instantText(row.head.openedAt),
    largestChangePercent: row.largestChangePercent,
    result: row.result.state === "won"
      ? { state: "won", registeredBusinessId: bigintText(row.result.registeredBusinessId) }
      : { state: row.result.state },
    floor: valueWire(row.floor),
    assignments: row.assignments.map(assignmentWire),
  };
}

function assignmentWire(row: ValueOrderAssignmentRow): OperatorValueOrderAssignment {
  return {
    ...businessWire(row.business),
    mainArea: areaWire(row.mainArea),
    sequence: row.sequence,
    firstAssignedAt: instantText(row.firstAssignedAt),
    value: valueWire(row.value),
    earlierAmounts: row.earlierAmounts.map((amount) => z.encode(moneyCodec, amount)),
    expectedWinRatio: row.expectedWinRatio,
    firstExpectedWinRatio: row.firstExpectedWinRatio,
    changePercent: row.changePercent,
    expectedRoundCount: row.expectedRoundCount,
    result: row.result,
    bid: row.bid === null ? null : { amount: z.encode(moneyCodec, row.bid.amount), sameAsAssigned: row.bid.sameAsAssigned },
  };
}
