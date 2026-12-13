/** @module 책임: 판정한 수집 표지를 공개 응답 `IntakeStatusV1Response`로 옮기는 presenter다(ADR 0045, ADR 0121). */
import type { IntakeLaneStatus, IntakeStatusV1Response } from "@eatbid/contracts";

import type { IntakeStatus, JudgedIntakeLane } from "../../application/intake-status";

function lane(record: JudgedIntakeLane): IntakeLaneStatus {
  return {
    state: record.state,
    lastPublishedAt: record.lastPublishedAt === null ? null : record.lastPublishedAt.toString(),
    runningSince: record.runningSince === null ? null : record.runningSince.toString(),
  };
}

export function toIntakeStatusResponse(status: IntakeStatus): IntakeStatusV1Response {
  return {
    notices: lane(status.notices),
    results: lane(status.results),
    visible: {
      // build id는 PostgreSQL bigint라 10진 문자열로만 나간다(ADR 0018).
      openAuctionBuildId: status.visible.openAuctionBuildId === null ? null : status.visible.openAuctionBuildId.toString(),
      roundSummaryBuildId: status.visible.roundSummaryBuildId === null ? null : status.visible.roundSummaryBuildId.toString(),
    },
    asOf: status.asOf.toString(),
  };
}
