/** @module 책임: 심화 분석 record를 공개 V1 응답으로 옮기고, 결과 셋으로 나눈 분모(`counts`)를 줄에서 센다. */
import type { AreaAnalysisV1Response } from "@eatbid/contracts";

import { bidRateWire, bigintText, instantText } from "../../../../platform/http/wire";
import type { AreaAnalysisExploreRecord } from "../../application/area-analysis-explore";
import type { EligibilityAreaRecord } from "../../application/area-analysis-reader";
import type { AreaAnalysisRecord, AreaAnalysisRowRecord } from "../../application/get-area-analysis";
import { ledgerRowBaseWire, ledgerWinnerWire } from "./auction-ledger.presenter";
import type { FirmNameView } from "../../application/firm-name-disclosure";
import { firmNameVerdict } from "./firm-name-wire";

function areaWire(area: EligibilityAreaRecord): AreaAnalysisV1Response["submittedAreas"][number]["value"] {
  return { codeValueId: bigintText(area.codeValueId), code: area.code, scheme: area.scheme, label: area.label };
}

export function toAreaAnalysisResponse(record: AreaAnalysisRecord, view: FirmNameView): AreaAnalysisV1Response {
  const outcomes = (state: AreaAnalysisRowRecord["outcome"]["state"]) => record.rows.filter((row) => row.outcome.state === state).length;
  return {
    asOf: instantText(record.asOf),
    calculationVersion: record.calculationVersion,
    window: record.window,
    floorRate: bidRateWire(record.floorRate),
    basis: { roundSummaryBuildId: bigintText(record.roundSummaryBuildId) },
    business: { businessId: bigintText(record.business.registeredBusinessId), linked: record.business.linked },
    area: record.area === null ? null : { value: areaWire(record.area.value), chosenBy: record.area.chosenBy },
    counts: {
      rows: record.rows.length,
      awarded: outcomes("awarded"),
      failed: outcomes("failed"),
      undetermined: outcomes("undetermined"),
    },
    // 낙찰 업체는 둘러보기에서만 줄에 있다(`include=explore`). 장부의 바탕 꼴은 그 칸을 옮기지 않는다.
    rows: record.rows.map((row) => ({
      ...ledgerRowBaseWire(row),
      ...ledgerWinnerWire(row.winner, view),
    })),
    firms: record.firms.map((firm) => {
      const verdict = firmNameVerdict(view, firm.supplierPartyId);
      return {
        supplierPartyId: verdict.shown ? bigintText(firm.supplierPartyId) : null,
        label: verdict.shown ? firm.label : null,
        ...verdict.stateField,
        mine: firm.mine,
        submitted: firm.submitted,
        ...firm.counts,
      };
    }),
    submittedAreas: record.submittedAreas.map(({ area, submitted }) => ({ value: areaWire(area), submitted })),
    ...(record.explore === undefined ? {} : { explore: exploreWire(record.explore) }),
  };
}

function exploreWire(explore: AreaAnalysisExploreRecord): NonNullable<AreaAnalysisV1Response["explore"]> {
  return {
    sidoRank: explore.sidoRank,
    participants: explore.participants,
    mostSubmitted: explore.mostSubmitted === null ? null : {
      value: areaWire(explore.mostSubmitted.value),
      auctionCount: explore.mostSubmitted.auctionCount,
      participants: explore.mostSubmitted.participants,
    },
    openAuctions: {
      totalCount: explore.openAuctions.totalCount,
      rows: explore.openAuctions.rows.map((row) => ({
        auctionId: bigintText(row.auctionAttemptId),
        organization: { organizationId: bigintText(row.organizationId), label: row.organizationLabel },
        displayBidNo: row.displayBidNo,
        title: row.title,
        closesAt: instantText(row.closesAt),
      })),
    },
  };
}
