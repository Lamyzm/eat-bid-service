/** @module 책임: 심화 분석 record를 공개 V1 응답으로 옮기고, 결과 셋으로 나눈 분모(`counts`)를 줄에서 센다. */
import type { AreaAnalysisV1Response } from "@eatbid/contracts";

import { bidRateWire, bigintText, instantText } from "../../../../platform/http/wire";
import type { AreaAnalysisRecord, AreaAnalysisRowRecord } from "../../application/get-area-analysis";
import { ledgerRowBaseWire } from "./auction-ledger.presenter";

export function toAreaAnalysisResponse(record: AreaAnalysisRecord): AreaAnalysisV1Response {
  const outcomes = (state: AreaAnalysisRowRecord["outcome"]["state"]) => record.rows.filter((row) => row.outcome.state === state).length;
  return {
    asOf: instantText(record.asOf),
    calculationVersion: record.calculationVersion,
    window: record.window,
    floorRate: bidRateWire(record.floorRate),
    basis: { roundSummaryBuildId: bigintText(record.roundSummaryBuildId) },
    business: { businessId: bigintText(record.business.registeredBusinessId), linked: record.business.linked },
    area: record.area === null ? null : {
      value: {
        codeValueId: bigintText(record.area.value.codeValueId),
        code: record.area.value.code,
        scheme: record.area.value.scheme,
        label: record.area.value.label,
      },
      chosenBy: record.area.chosenBy,
    },
    counts: {
      rows: record.rows.length,
      awarded: outcomes("awarded"),
      failed: outcomes("failed"),
      undetermined: outcomes("undetermined"),
    },
    rows: record.rows.map(ledgerRowBaseWire),
    firms: record.firms.map((firm) => ({
      supplierPartyId: bigintText(firm.supplierPartyId),
      label: firm.label,
      mine: firm.mine,
      submitted: firm.submitted,
      ...firm.counts,
    })),
  };
}
