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
import { auctionLedgerValueSchema } from "../me/auction-ledger.response";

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
  /**
   * 넣은 금액이 이 공고의 하한 금액보다 낮은가다. `include=draw`를 물을 때만 key가 있다. 원 단위로 서버가 견준다 — 화면이 셋째 자리로 자른 %끼리
   * 견주면 판정이 뒤집히는 공고가 있다(PDR-0040 결정 12). 금액이나 하한을 모르면 null이다. 철회한 업체도 같은 규칙으로 견준다.
   */
  belowFloor: z.boolean().nullable().optional(),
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

/** 명단이 공개된 공고의 추첨 결과다. 후보를 관측하지 못했어도 예정가격은 알 수 있다. */
const publishedDrawSchema = z.strictObject({
  /** 원천이 적은 예정가격이다. 뽑힌 후보의 평균으로 채우지 않는다. 관측하지 못했으면 null이다. */
  plannedAmount: moneyWireSchema.nullable(),
  /** 이 공고의 하한이다. 장부·공고 상세와 같은 셈이라 같은 공고에서 같은 숫자다. 예정가격이나 하한율을 모르거나 단가로 적힌 공고는 null이다. */
  floor: auctionLedgerValueSchema.nullable(),
});

/** `pending`은 명단 공개 전이라 상태만 있다. `not-observed`는 공개됐지만 후보를 관측하지 못했거나 아직 옮기지 않은 공고다. */
export const auctionDrawSchema = z.discriminatedUnion("state", [
  z.strictObject({ state: z.literal("pending") }),
  publishedDrawSchema.safeExtend({ state: z.literal("not-observed") }),
  publishedDrawSchema.safeExtend({
    state: z.literal("observed"),
    candidates: z.array(auctionDrawCandidateSchema).min(1).max(64),
  }),
]).meta({ id: "AuctionDraw" });

export const auctionRosterAwardSchema = z.strictObject({
  rosterOrdinal: nonNegativeCountSchema,
  sourceCalculatedAmount: moneyWireSchema,
  bidRate: observedBidRateWireSchema,
  secondRate: observedBidRateWireSchema.nullable(),
}).meta({ id: "AuctionRosterAward" });

export const auctionRosterMetaSchema = z.strictObject({
  rowCount: nonNegativeCountSchema,
  // 소스가 상세에 적은 참여 수. 마감 전에는 상세를 마지막으로 부른 때의 값에 머물므로(ADR 0136) 지금 참여 수는 `participation`에서 읽는다.
  sourceRosterSize: nonNegativeCountSchema.nullable(),
  observedAt: instantTextSchema,
  provenance: auctionProvenanceSchema,
}).meta({ id: "AuctionRosterMeta" });
