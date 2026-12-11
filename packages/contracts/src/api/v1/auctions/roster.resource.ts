/** @module 책임: 회차 명단의 업체 참조·의미 값과 같은 관측의 낙찰·출처 resource를 정의한다. */
import { z } from "zod";
import { nonNegativeCountSchema } from "../../../atoms/count";
import { positiveBigintTextSchema } from "../../../atoms/identifier";
import { instantTextSchema } from "../../../atoms/instant";
import { codeReferenceSchema } from "../../../values/code-reference";
import { firmNameStateSchema } from "../../../values/firm-name-state";
import { moneyWireSchema } from "../../../values/money";
import { auctionProvenanceSchema } from "../../../values/provenance";
import { observedBidRateWireSchema } from "../../../values/rate";

export const auctionRosterSubmissionSchema = z.strictObject({
  submissionId: positiveBigintTextSchema,
  rosterOrdinal: nonNegativeCountSchema,
  // 정정 요청으로 닫은 업체와 이용권 없는 계정이 보는 다른 업체는 이름과 두 ID를 모두 비운다(`FirmNameState`). eaT 계정 ID도
  // 업체를 다시 찾는 열쇠라서다. 상태 칸은 `include=name-state`일 때만 싣는다.
  supplier: z.strictObject({
    supplierPartyId: positiveBigintTextSchema.nullable(),
    sourceSupplierAccountId: positiveBigintTextSchema.nullable(),
    name: z.string().min(1).max(512).nullable(),
    nameState: firmNameStateSchema.optional(),
  }),
  // BID_CALC_AMT에는 자리표시자가 있으므로 제출 금액과 이름부터 분리한다(ADR 0041).
  sourceCalculatedAmount: moneyWireSchema,
  submittedAmount: moneyWireSchema.nullable(),
  bidRate: observedBidRateWireSchema,
  rank: nonNegativeCountSchema.nullable(),
  submittedAt: instantTextSchema.nullable(),
  sourceStatus: codeReferenceSchema,
  withdrawal: codeReferenceSchema.nullable(),
}).meta({ id: "AuctionRosterSubmission" });

export const auctionRosterAwardSchema = z.strictObject({
  rosterOrdinal: nonNegativeCountSchema,
  sourceCalculatedAmount: moneyWireSchema,
  bidRate: observedBidRateWireSchema,
  secondRate: observedBidRateWireSchema.nullable(),
}).meta({ id: "AuctionRosterAward" });

export const auctionRosterMetaSchema = z.strictObject({
  rowCount: nonNegativeCountSchema,
  sourceRosterSize: nonNegativeCountSchema.nullable(),
  observedAt: instantTextSchema,
  provenance: auctionProvenanceSchema,
}).meta({ id: "AuctionRosterMeta" });
