/** @module 책임: 오늘 넣을 공고 record를 공개 V1 응답으로 직렬화하는 순수 presenter다(#1556). */
import type { MyPanelTodayV1Response } from "@eatbid/contracts";

import { bidRateWire, bigintText, instantText, martBuildLineageWire } from "../../../../../platform/http/wire";
import type { MyPanelTodayRecord } from "../../application/list-my-panel-today";

export function toMyPanelTodayResponse(record: MyPanelTodayRecord): MyPanelTodayV1Response {
  return {
    day: record.day,
    total: record.total,
    notices: record.notices.map((notice) => ({
      auctionId: bigintText(notice.auctionAttemptId),
      organizationLabel: notice.organizationLabel,
      itemLabel: notice.itemLabel,
      floorRate: bidRateWire(notice.floorRate),
      closesAt: instantText(notice.closesAt),
      enteredBusinessIds: notice.enteredBusinessIds.map((id) => bigintText(id)),
    })),
    meta: {
      asOf: instantText(record.asOf),
      calculationVersion: record.calculationVersion,
      snapshotBuild: martBuildLineageWire(record.snapshotLineage),
      firmRoundBuild: martBuildLineageWire(record.firmRoundLineage),
    },
  };
}
