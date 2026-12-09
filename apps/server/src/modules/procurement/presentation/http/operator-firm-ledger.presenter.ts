/** @module 책임: 운영자 업체 장부 record를 공개 V1 응답으로 옮기고, 결과 셋으로 나눈 분모(`counts`)를 줄에서 센다(#403). */
import type { OperatorFirmLedgerRowWire, OperatorFirmLedgerV1Response } from "@eatbid/contracts";

import { bigintText, instantText } from "../../../../platform/http/wire";
import type { OperatorFirmLedgerRecord, OperatorFirmLedgerRowRecord } from "../../application/get-operator-firm-ledger";
import { ledgerRowFactsWire, valueWire } from "./auction-ledger.presenter";

function rowWire(row: OperatorFirmLedgerRowRecord): OperatorFirmLedgerRowWire {
  const { eatbid, own } = row;
  return {
    ...ledgerRowFactsWire(row),
    own: { value: valueWire(own.value), belowFloor: own.belowFloor, won: own.won },
    eatbid: eatbid.state === "value"
      ? { state: "value", kind: eatbid.kind, value: valueWire(eatbid.value), version: eatbid.version }
      : { state: "none", reason: eatbid.reason },
  };
}

export function toOperatorFirmLedgerResponse(record: OperatorFirmLedgerRecord): OperatorFirmLedgerV1Response {
  const rows = record.rows.map(rowWire);
  const outcomes = (state: OperatorFirmLedgerRowRecord["outcome"]["state"]) => record.rows.filter((row) => row.outcome.state === state).length;
  return {
    asOf: instantText(record.asOf),
    calculationVersion: record.calculationVersion,
    window: record.window,
    basis: {
      roundSummaryBuildId: bigintText(record.roundSummaryBuildId),
      learnedValueBuild: record.learnedValueBuild === null ? null : {
        buildId: bigintText(record.learnedValueBuild.buildId),
        computedAt: instantText(record.learnedValueBuild.computedAt),
      },
    },
    firm: {
      supplierPartyId: bigintText(record.firm.supplierPartyId),
      supplierLabel: record.firm.supplierLabel,
      businessNumber: record.firm.businessNumber,
    },
    counts: { rows: rows.length, awarded: outcomes("awarded"), failed: outcomes("failed"), undetermined: outcomes("undetermined") },
    rows,
  };
}
