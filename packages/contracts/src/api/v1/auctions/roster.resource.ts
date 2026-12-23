/** @module 책임: 회차 명단의 업체 참조·의미 값과 같은 관측의 낙찰·예비가격 추첨·출처 resource를 정의한다. */
import { z } from "zod";
import { nonNegativeCountSchema } from "../../../atoms/count";
import { positiveBigintTextSchema } from "../../../atoms/identifier";
import { instantTextSchema } from "../../../atoms/instant";
import { sourceCodeSchema } from "../../../atoms/source-code";
import { codeReferenceSchema } from "../../../values/code-reference";
import { moneyWireSchema } from "../../../values/money";
import { auctionProvenanceSchema } from "../../../values/provenance";
import { observedBidRateWireSchema, reservePriceRatioWireSchema } from "../../../values/rate";

export const auctionRosterSubmissionSchema = z.strictObject({
  submissionId: positiveBigintTextSchema,
  rosterOrdinal: nonNegativeCountSchema,
  supplier: z.strictObject({
    supplierPartyId: positiveBigintTextSchema,
    sourceSupplierAccountId: positiveBigintTextSchema,
    name: z.string().min(1).max(512).nullable(),
  }),
  // BID_CALC_AMT에는 자리표시자가 있으므로 제출 금액과 이름부터 분리한다(ADR 0041).
  sourceCalculatedAmount: moneyWireSchema,
  submittedAmount: moneyWireSchema.nullable(),
  bidRate: observedBidRateWireSchema,
  rank: nonNegativeCountSchema.nullable(),
  submittedAt: instantTextSchema.nullable(),
  sourceStatus: codeReferenceSchema,
  withdrawal: codeReferenceSchema.nullable(),
  /**
   * 이 업체가 고른 예비가격 번호다. `include=draw`를 물을 때만 key가 있다. 명단 공개 전에는 null이고, 빈 배열은 원천이 번호를 보내지 않은
   * 줄이다 — 고르지 않았다는 뜻으로 읽지 않는다. 번호는 `draw.candidates[].sequence`를 가리키며 상한은 수집 계약과 같다.
   */
  drawNumbers: z.array(sourceCodeSchema).max(8).nullable().optional(),
}).meta({ id: "AuctionRosterSubmission" });

/** 예비가격 후보 하나다. 뽑힘은 원천의 표시이고 업체들이 고른 표 수로 다시 셈하지 않는다(ADR 0134 결정 1). */
export const auctionDrawCandidateSchema = z.strictObject({
  sequence: sourceCodeSchema,
  /** 기초금액 대비 배율이다. */
  ratio: reservePriceRatioWireSchema,
  amount: moneyWireSchema,
  /** 원천 표시를 모르면 null이다. */
  selected: z.boolean().nullable(),
}).meta({ id: "AuctionDrawCandidate" });

/** `pending`은 명단 공개 전, `not-observed`는 공개됐지만 후보를 관측하지 못한 공고다. 두 상태에는 후보 칸이 없다. */
export const auctionDrawSchema = z.discriminatedUnion("state", [
  z.strictObject({ state: z.literal("pending") }),
  z.strictObject({ state: z.literal("not-observed") }),
  z.strictObject({ state: z.literal("observed"), candidates: z.array(auctionDrawCandidateSchema).min(1).max(64) }),
]).meta({ id: "AuctionDraw" });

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
