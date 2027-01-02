/** @module 책임: 투찰 기록과 링크 use case의 결과를 공개 V1 응답으로 옮긴다(ADR 0163). 공개 응답에는 계약이 정한 칸만 하나씩 적는다. */
import type {
  FirmRecordNextRank,
  FirmRecordV1Response,
  IssueOperatorFirmRecordLinkOutcome,
  OperatorFirmRecordLink,
  OperatorFirmRecordLinkV1Response,
} from "@eatbid/contracts";

import { baseRelativeBidRateWire, bigintText } from "../../../../../platform/http/wire";
import { rateDifference } from "../../../../procurement/domain/percentage-point-difference";
import type { NextRankRecord } from "../../../../procurement/shared/firm-period/application/firm-period-reader";
import { averageAwardCountText } from "../../../shared/listed-firms/domain/firm-standing";
import type { RecordLinkState } from "../../application/manage-firm-record-link";
import type { FirmRecord, RecordedNotices } from "../../application/read-firm-record";
import { maskedBusinessNumber } from "../../domain/masked-business-number";
import { opensThrough, type RecordLink } from "../../domain/record-link";

const nextRankWire = (notice: NextRankRecord): FirmRecordNextRank => ({
  openedOn: notice.openedOn,
  organizationLabel: notice.organizationLabel,
  title: notice.title,
  rosterSize: notice.rosterSize,
  ownAmount: notice.amounts?.own ?? null,
  awardedAmount: notice.amounts?.awarded ?? null,
  gapAmount: notice.amounts?.gap ?? null,
  ownRate: baseRelativeBidRateWire(notice.ownRate),
  awardedRate: baseRelativeBidRateWire(notice.awardedRate),
  gapRate: { value: rateDifference(notice.ownRate, notice.awardedRate), unit: "percentage-points" },
});

const recordedWire = ({ fromKst, throughKst, totals, months, nextRanks, comparison }: RecordedNotices): FirmRecordV1Response["record"] => ({
  status: "recorded",
  period: { fromKst, throughKst },
  totals: {
    bidCount: totals.bidCount,
    awardedCount: totals.awardedCount,
    belowFloorCount: totals.belowFloorCount,
    averageAwardCount: averageAwardCountText(totals.averageAwardCount),
    nextRankCount: totals.nextRankCount,
    awardedAmount: totals.awardedAmount,
  },
  months: months.map((month) => ({
    month: month.month,
    bidCount: month.bidCount,
    awardedCount: month.awardedCount,
    belowFloorCount: month.belowFloorCount,
    averageAwardCount: averageAwardCountText(month.averageAwardCount),
  })),
  nextRanks: nextRanks.map(nextRankWire),
  comparison: comparison.status === "compared"
    ? { status: "compared", total: comparison.total, months: [...comparison.months] }
    : { status: comparison.status },
});

export const toFirmRecordResponse = ({ holder, recorded }: FirmRecord): FirmRecordV1Response => ({
  firm: {
    name: holder.name,
    maskedBusinessNumber: holder.businessNumber === null ? null : maskedBusinessNumber(holder.businessNumber),
  },
  contactPhoneNumber: holder.contactPhoneNumber,
  record: recorded === null ? { status: "no-notice" } : recordedWire(recorded),
});

const linkWire = (link: RecordLink): OperatorFirmRecordLink => ({ token: link.token, opensThroughKst: opensThrough(link) });

export const toRecordLinkResponse = ({ supplierPartyId, hasRecord, link }: RecordLinkState): OperatorFirmRecordLinkV1Response => ({
  supplierPartyId: bigintText(supplierPartyId),
  hasRecord,
  link: link === null ? null : linkWire(link),
});

export const toIssueOutcome = (link: RecordLink | null): IssueOperatorFirmRecordLinkOutcome =>
  link === null ? { kind: "no-record" } : { kind: "issued", link: linkWire(link) };
