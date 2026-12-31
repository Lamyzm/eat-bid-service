/** @module 책임: 오늘 투찰 화면 한 장의 공개 응답(관심 지역 상태·사업장별 목록 지역·마감 창·맞춤·아침 갱신·학습 맞춤 방법 머리·공고 행)을 소유한다. */
import { z } from "zod";

import { kstDateTextSchema, kstMonthTextSchema } from "../../../atoms/calendar";
import { nonNegativeCountSchema } from "../../../atoms/count";
import { canonicalDecimalTextSchema } from "../../../atoms/decimal";
import { positiveBigintTextSchema } from "../../../atoms/identifier";
import { instantTextSchema } from "../../../atoms/instant";
import { externalBidIdSchema } from "../../../atoms/source-code";
import { eligibilityAreaSchema, maxEligibilityAreaSelection } from "../../../values/eligibility-area";
import { moneyWireSchema } from "../../../values/money";
import { bidRateWireSchema } from "../../../values/rate";
import { supplierFirmSchema } from "../../../values/supplier-firm";
import { maxRegisteredBusinesses } from "./business.resource";
import { businessValueModelsSchema } from "./value-models.response";
import {
  bidPositionMarketEvidenceSchema,
  bidPositionMarketPickReasonSchema,
  bidPositionMarketPickSchema,
  bidPositionResultSchema,
  bidPositionRuleSchema,
  bidPositionSchema,
  morningHabitCellSchema,
  morningHabitMethodSchema,
} from "../auctions/get-auction-bid-position.response";

const marketPositionSchema = bidPositionSchema.pick({ order: true, amount: true, baseRelativeRate: true });
// 예비는 두 장 뒤의 3~5순위다. 두 장 자리(1~2)와 같은 순번 공간을 쓰면 화면이 1번 사업자 금액과 예비를 섞어 읽는다.
const spareMarketPositionSchema = bidPositionSchema.pick({ amount: true, baseRelativeRate: true })
  .safeExtend({ order: z.number().int().min(3).max(5) });

/**
 * 행마다 맞춤 금액이다. 배수는 요청 하나에 한 번 고른 같은 값이라 여기에는 금액만 싣고, 방법 판·창·근거는 머리
 * (`marketPick`)에 한 번 싣는다. 예비는 표본 밖 성적을 잰 적 없는 순위라 두 장 자리와 따로 둔다(PDR-0008).
 */
export const bidBoardMarketCellSchema = z.discriminatedUnion("state", [
  z.strictObject({
    state: z.literal("applicable"),
    positions: z.array(marketPositionSchema).min(1).max(2),
    single: marketPositionSchema,
    spares: z.array(spareMarketPositionSchema).max(3),
  }),
  z.strictObject({
    state: z.literal("not-applicable"),
    reasons: z.array(bidPositionMarketPickReasonSchema).min(1).max(5),
  }),
]).meta({ id: "BidBoardMarketCell" });

/** 학습 맞춤의 판이다. 모형 sha256 앞 12자리이고 화면 장부의 판과 같은 값이다(ADR 0076 결정 9). */
export const learnedPickVersionSchema = z.string().regex(/^[0-9a-f]{12}$/).meta({ id: "LearnedPickVersion" });

/**
 * 학습 맞춤 업체가 이번 달 맞춤(그 업체 혼자의 한 장)으로 물러선 까닭이다(ADR 0076 결정 6). 공고 내용 바뀜은 값을 계산한 개정본과
 * 지금 최신 개정본의 입력 열이 다른 것이고, 값 표를 읽지 못함은 값 표 장애다 — 장애로 넣을 공고 전체를 잃지 않으려고 물러선다.
 * 모형 없음은 계산에 쓸 활성 모형이 없는 것이고, 값 없음은 모형은 있는데 값 줄이 없는 것이다. 기억 공고가 문턱보다 적어 값을 만들지 않은 것도 여기에 든다 — 값 표는 문턱을 넘은
 * 줄만 두므로 둘을 가르려면 dataplane의 기억 창을 서버가 다시 세야 하고, 화면은 까닭을 보이지 않는다(2026-12 판단, #257).
 */
export const learnedPickFallbackReasonSchema = z.enum([
  "model-missing",
  "no-value",
  "auction-inputs-changed",
  "registration-unlinked",
  "learned-data-unavailable",
]).meta({ id: "LearnedPickFallbackReason" });

/** 값 한 칸의 금액과 기초금액 대비 %다. 넣을 공고 값 칸·확장·보이는 쪽 값(#1246)이 같은 꼴을 쓴다. */
export const learnedPositionSchema = bidPositionSchema.pick({ amount: true, baseRelativeRate: true });

/**
 * 학습 맞춤 업체 한 곳이 이 공고에 넣을 한 장이다. 학습 값이거나, 물러선 까닭과 함께 그 업체 혼자의 이번 달 맞춤 값이거나, 그것도
 * 없으면 까닭만 싣는다. 값마다의 예측 자리 값은 싣지 않는다 — 고르는 순간 잰 기대라 낙관적이다(ADR 0076 결정 8).
 */
export const bidBoardLearnedFirmCellSchema = z.discriminatedUnion("state", [
  z.strictObject({ state: z.literal("learned"), version: learnedPickVersionSchema, position: learnedPositionSchema }),
  z.strictObject({ state: z.literal("fallback"), fallbackReason: learnedPickFallbackReasonSchema, position: learnedPositionSchema }),
  z.strictObject({
    state: z.literal("not-applicable"),
    fallbackReason: learnedPickFallbackReasonSchema,
    reasons: z.array(bidPositionMarketPickReasonSchema).min(1).max(5),
  }),
]).meta({ id: "BidBoardLearnedFirmCell" });

/**
 * 하한 90% 공고 한 줄의 학습 맞춤 칸이다. 같은 워크스페이스의 다른 사업장은 학습 맞춤 업체를 뺀 나머지로 지금 계산식을 돌린 값을
 * 받는다(`others`, 다른 사업장이 없으면 null). 이 섞인 조합은 연구가 검증하지 않아 복기에서 따로 센다(ADR 0076 결정 6).
 */
export const bidBoardLearnedPickCellSchema = z.strictObject({
  firm: bidBoardLearnedFirmCellSchema,
  others: bidBoardMarketCellSchema.nullable(),
}).meta({ id: "BidBoardLearnedPickCell" });

/**
 * 이 워크스페이스가 그 공고의 금액을 받는지다(ADR 0071 결정 9). 금액은 공고마다 자리를 가진 워크스페이스 한 곳에만 나가므로, 받지 않는
 * 줄은 금액 칸이 모두 null이다. 까닭은 셋으로 읽힌다 — 내 자리가 그 공고에 걸치지 않음(`no-seat`), 걸쳤지만 다른 곳이 먼저 맡음
 * (`other-workspace`), 공고 사정(`no-item`·`closed`·`deadline-unknown`)이나 판정 실패(`unavailable`). 판정 실패는 받을 수 있다고
 * 추측하지 않고 금액을 내지 않는다.
 */
export const amountWithheldReasonSchema = z.enum([
  "no-seat",
  "other-workspace",
  "no-item",
  "closed",
  "deadline-unknown",
  "unavailable",
]).meta({ id: "AmountWithheldReason" });

export const bidBoardAmountAccessSchema = z.discriminatedUnion("state", [
  z.strictObject({ state: z.literal("granted") }),
  z.strictObject({ state: z.literal("withheld"), reason: amountWithheldReasonSchema }),
]).meta({ id: "BidBoardAmountAccess" });

/**
 * 사업장 하나가 이 공고에 받을 값 한 칸이다(#533). 서버 한 곳이 학습 맞춤 → 이번 달 맞춤 → 전국 규칙 순서로 고르고, 넣을 공고 화면과
 * 확장 패널은 이 칸을 그대로 그린다 — 두 화면이 순서를 따로 가지면 같은 공고에 다른 값을 보인다(ADR 0076 결정 6). `method`는 실제로
 * 고른 방법이다. 값을 못 내면 까닭 셋 중 하나다: 계정 이용권이 없음(`no-pass`, ADR 0089 결정 1), 기다리면 오는 값(`not-computed` —
 * 기초금액·참여 수 미관측 같은 공고 사정이나 판정 실패), 이 공고에는 내지 않는 값(`not-offered`).
 */
export const businessValueMethodSchema = z.enum(["learned", "market-pick", "national-rule"]).meta({ id: "BusinessValueMethod" });

export const businessValueSchema = z.discriminatedUnion("state", [
  z.strictObject({ state: z.literal("value"), method: businessValueMethodSchema, position: learnedPositionSchema }),
  z.strictObject({ state: z.literal("no-pass") }),
  z.strictObject({ state: z.literal("not-computed") }),
  z.strictObject({ state: z.literal("not-offered") }),
]).meta({ id: "BusinessValue" });

/** 등록 사업장 id로 값 칸을 짝짓는다. 화면이 등록 순서로 다시 맞추면 순서가 어긋날 때 남의 값을 그린다. */
export const bidBoardBusinessValueSchema = z.strictObject({
  registeredBusinessId: positiveBigintTextSchema,
  value: businessValueSchema,
}).meta({ id: "BidBoardBusinessValue" });

/**
 * 전국 규칙 값으로 물러선 까닭이다(#502·#505, 화면 `전국 값` 표지). 업체의 직전 석 달 하한 90% 공고가 맞춤 문턱보다 적으면 그 건수
 * (`few-bids`, 업체로 아직 안 이어진 번호는 0건), 지난 12달 투찰 가운데 품목을 관측한 공고가 있는데 이 공고의 품목 원자와 겹치는 것이
 * 하나도 없으면 `first-item`이다. 품목을 관측한 투찰이 없으면 첫 품목이라 단정하지 않는다(AGENTS 3).
 */
export const bidBoardNationalReasonSchema = z.discriminatedUnion("reason", [
  z.strictObject({ reason: z.literal("few-bids"), bidCount: nonNegativeCountSchema }),
  z.strictObject({ reason: z.literal("first-item") }),
]).meta({ id: "BidBoardNationalReason" });

/**
 * 사업장 하나가 이 공고에서 받는 값 칸이다(`include=business-cells`). 값 고르는 순서는 `businessValueSchema`와 같고 갈래가 셋 더 있다.
 * 전국 규칙 값이면 물러선 까닭(`nationalReason`, 모르면 null), 값을 받지 않는 사업장(`not-receiving` — 지금은 넣을 지역을 아직 정하지
 * 않은 사업장 하나뿐), 이 공고의 참가제한지역이 사업장 지역 밖(`out-of-area`)이다. 받지 않는 칸·지역 밖 칸의 값은 계산하지도 장부에
 * 남기지도 않는다. `not-opened`는 한 계정의 사업장끼리 값을 나눠 공고를 열어야 정해지는 값이고(ADR 0142), `include=not-opened`를 보내지 않은
 * 요청에는 `not-computed`로 낸다. 확장이 쓰는 `businessValueSchema`를 넓히면 배포된 확장이 strict 응답을 거부해서 새 schema로 둔다.
 */
export const bidBoardValueCellSchema = z.discriminatedUnion("state", [
  z.strictObject({
    state: z.literal("value"),
    method: businessValueMethodSchema,
    position: learnedPositionSchema,
    nationalReason: bidBoardNationalReasonSchema.nullable(),
  }),
  z.strictObject({ state: z.literal("no-pass") }),
  z.strictObject({ state: z.literal("not-computed") }),
  z.strictObject({ state: z.literal("not-offered") }),
  z.strictObject({ state: z.literal("not-opened") }),
  z.strictObject({ state: z.literal("not-receiving"), reason: z.enum(["area-unset"]) }),
  z.strictObject({ state: z.literal("out-of-area") }),
]).meta({ id: "BidBoardValueCell" });

export const bidBoardBusinessCellSchema = z.strictObject({
  registeredBusinessId: positiveBigintTextSchema,
  cell: bidBoardValueCellSchema,
}).meta({ id: "BidBoardBusinessCell" });

/**
 * 쪽 나눔(`page=deadline-groups`)을 보낸 요청에만 싣는다. 줄은 마감 순 100줄이다. `openAuctionBuildId`는 줄을 읽은 활성 열린 공고 build
 * (아직 없으면 null), `valueLedgerAt`은 이 응답의 값 칸이 화면 장부에 남은 기준 시각이다 — 같은 화면을 나중에 재현할 때 둘이 계보다(AGENTS 7).
 */
export const bidBoardPageSchema = z.strictObject({
  nextCursor: positiveBigintTextSchema.nullable(),
  openAuctionBuildId: positiveBigintTextSchema.nullable(),
  valueLedgerAt: instantTextSchema,
}).meta({ id: "BidBoardPage" });

export const bidBoardRowSchema = z.strictObject({
  auctionId: positiveBigintTextSchema,
  closesAt: instantTextSchema.nullable(),
  organizationLabel: z.string().min(1).max(200).nullable(),
  title: z.string().min(1).max(500).nullable(),
  itemLabel: z.string().min(1).max(200).nullable(),
  displayBidNo: z.string().min(1).max(64).nullable(),
  baseAmount: moneyWireSchema.nullable(),
  floorRate: bidRateWireSchema.nullable(),
  bidCount: nonNegativeCountSchema.nullable(),
  observedAt: instantTextSchema,
  // 기초금액이 아직 관측되지 않은 공고는 두 방법 모두 금액을 만들 수 없어 null이다. 행을 빼면 공고를 놓치고, 이유 enum에
  // 없는 값을 지어내면 계약이 거짓이 된다 — 화면은 `baseAmount: null`을 보고 "기초금액 미확인"이라고 말한다.
  // 이 워크스페이스가 그 공고의 금액을 받지 않아도(ADR 0071 결정 9) 금액 칸 넷은 모두 null이다. 까닭은 `amountAccess`가 말한다.
  rule: bidPositionResultSchema.nullable(),
  market: bidBoardMarketCellSchema.nullable(),
  // `include=morning-habit`으로 요청할 때만 싣는다. 기초금액이 없는 공고는 금액을 만들 수 없어 null이다.
  morningHabit: morningHabitCellSchema.nullable().optional(),
  // `include=learned-pick`으로 요청할 때만 싣는다. 켜진 업체가 없거나, 하한율이 90이 아니거나(88은 지금 규칙), 기초금액이 없으면
  // null이다.
  learnedPick: bidBoardLearnedPickCellSchema.nullable().optional(),
  // `include=amount-access`로 요청할 때만 싣는다. 기초금액이 없어 금액을 만들 수 없는 줄은 배정을 묻지 않아 null이다.
  amountAccess: bidBoardAmountAccessSchema.nullable().optional(),
  // `include=business-values`로 요청할 때만 싣는다. 활성 등록 사업장마다 등록 순서로 한 칸이다.
  businessValues: z.array(bidBoardBusinessValueSchema).max(maxRegisteredBusinesses).optional(),
  // `include=business-cells`로 요청할 때만 싣는다. 활성 등록 사업장마다 등록 순서로 한 칸이고, `businessId`로 좁히면 고른 사업장만이다.
  businessCells: z.array(bidBoardBusinessCellSchema).max(maxRegisteredBusinesses).optional(),
  // 운영자 둘러보기에서 `include=firm-cell`로 요청할 때만 싣는다(#963). 그 업체가 고객 사업장으로 받는 칸과 같은 판정이다 — 둘러보기가
  // 이번 달 맞춤(`market`)을 따로 옮겨 그리면 운영자가 고객이 받지 않은 값을 본다.
  firmCell: bidBoardValueCellSchema.optional(),
  // `include=value-models`로 요청할 때만 싣는다(ADR 0124, #1004). 값을 받는 사업장마다 이번 달 선정과 모델별 이 공고 값·최근 6개월 성적이다.
  // 업체로 이어지지 않은 사업장은 성적이 없어 빠진다.
  valueModels: z.array(businessValueModelsSchema).max(maxRegisteredBusinesses).optional(),
  // `include=external-bid-id`로 요청할 때만 싣는다(#1446). 열린 공고 목록(`listOpenAuctions`)의 같은 칸과 같은 값이다.
  externalBidId: externalBidIdSchema.optional(),
}).meta({ id: "BidBoardRow" });

/**
 * 배수는 요청당 한 번 고르므로 방법 판·창·공고 수·근거를 머리에 한 번 싣는다. 근거는 공고 상세 응답에서는 결과 안에 있지만
 * 여기서는 결과와 무관하게 늘 보여야 해 머리로 올린다. 같은 bid-position family 안의 조립이다(AGENTS 16).
 */
export const bidBoardMarketPickSchema = bidPositionMarketPickSchema.omit({ result: true }).safeExtend({
  state: z.enum(["picked", "not-applicable"]),
  reasons: z.array(bidPositionMarketPickReasonSchema).max(5),
  marketRounds: nonNegativeCountSchema.nullable(),
  linkedBusinesses: nonNegativeCountSchema,
  evidence: z.array(bidPositionMarketEvidenceSchema).min(1),
}).meta({ id: "BidBoardMarketPick" });

/** 학습 맞춤 모형 한 벌의 근거다. 줄마다 계산한 모형이 다를 수 있어 응답에 쓰인 모형만 싣는다(ADR 0076 결정 8). */
export const learnedPickModelSchema = z.strictObject({
  version: learnedPickVersionSchema,
  // 운영 학습으로 만든 모형인지, 연구 동결본을 그대로 옮긴 모형인지다(2026-12는 연구 동결본).
  trainedBy: z.enum(["operational", "research-freeze"]),
  codeVersion: z.string().min(1).max(64),
  openedMonth: kstMonthTextSchema,
  trainingFromMonth: kstMonthTextSchema,
  trainingThroughMonth: kstMonthTextSchema,
  validationMonth: kstMonthTextSchema,
  // 검증 달 기대 낙찰을 같은 달 이번 달 맞춤(B0) 기대 낙찰로 나눈 값이다.
  validationRatioToB0: canonicalDecimalTextSchema,
}).meta({ id: "LearnedPickModel" });

/**
 * 봉인된 확인 달 성적 한 범위다. 기대 비율은 B0 대비 기대 낙찰과 95% 구간, 재생은 실제 예정가격으로 다시 센 낙찰 수, 보정 상태는
 * 실현 ÷ 고를 때 기대다(ADR 0027·0076 결정 8). 값마다의 확률 대신 이 상수표가 근거다.
 */
export const learnedPickEvidenceSchema = z.strictObject({
  scope: z.enum(["national", "gimhae"]),
  expectedWinsRatioToB0: canonicalDecimalTextSchema,
  expectedWinsRatioLower: canonicalDecimalTextSchema,
  expectedWinsRatioUpper: canonicalDecimalTextSchema,
  replayWins: nonNegativeCountSchema,
  replayWinsB0: nonNegativeCountSchema,
  realizedOverExpected: canonicalDecimalTextSchema,
  realizedOverExpectedB0: canonicalDecimalTextSchema,
}).meta({ id: "LearnedPickEvidence" });

/**
 * `include=learned-pick`일 때 머리에 한 번 싣는다. 켜진 업체가 없으면 `off`다. 둘러보기는 스위치 대신 고른 업체 하나로 늘 `on`이다 —
 * 값 읽기는 워크스페이스 구성과 무관하게 같은 업체·같은 공고면 같은 값을 낸다(ADR 0076 결정 6). 값 build가 아직 없으면
 * `valueBuild`가 null이고 줄은 모두 물러선다.
 */
export const bidBoardLearnedPickSchema = z.discriminatedUnion("state", [
  z.strictObject({ state: z.literal("off") }),
  z.strictObject({
    state: z.literal("on"),
    supplierPartyId: positiveBigintTextSchema,
    valueBuild: z.strictObject({ computedAt: instantTextSchema }).nullable(),
    models: z.array(learnedPickModelSchema).max(3),
    confirmation: z.strictObject({
      fromMonth: kstMonthTextSchema,
      throughMonth: kstMonthTextSchema,
      evidence: z.array(learnedPickEvidenceSchema).min(1).max(2),
    }),
  }),
]).meta({ id: "BidBoardLearnedPick" });

/**
 * 운영자가 `firm`으로 업체 하나를 둘러볼 때만 싣는다(#251, 응답 key는 opt-in으로만 더한다). 공고는 그 업체가 맞춤 창에서 하한
 * 90 공고에 넣은 eaT 참가제한지역 코드와 정확히 같은 지역의 공고다(AGENTS 6). 워크스페이스 관심 지역은 쓰지 않는다. 넣은 공고가
 * 없는 업체는 지역이 비고 행도 없다.
 */
export const bidBoardBrowseSchema = z.strictObject({
  firm: supplierFirmSchema,
  eligibilityAreas: z.array(eligibilityAreaSchema).max(maxEligibilityAreaSelection),
}).meta({ id: "BidBoardBrowse" });

/**
 * 사업장 하나의 목록 지역이 어디서 왔는지다(#222 사용자 결정, #419). 지난 투찰에서 받은 eaT 참가제한지역 코드가 먼저이고, 지난 투찰이
 * 없으면 운영자가 정한 지역이다. 둘 다 없으면 `unset`이고 그 사업장 몫의 공고는 없다 — 지역을 추측해 넓히지 않는다(AGENTS 3).
 */
export const bidBoardBusinessAreaSourceSchema = z.enum(["past-bids", "operator", "unset"]).meta({ id: "BidBoardBusinessAreaSource" });

/**
 * 목록을 고른 사업장 한 곳의 지역이다. 코드가 정확히 같은 공고만 고른다 — 김해시를 고른 사업장에 경남 전체를 끼워 넣지 않는다
 * (AGENTS 6). 이름·번호는 등록 화면이 이미 갖고 있어 등록 id만 싣는다.
 */
export const bidBoardBusinessAreaSchema = z.strictObject({
  registeredBusinessId: positiveBigintTextSchema,
  source: bidBoardBusinessAreaSourceSchema,
  eligibilityAreas: z.array(eligibilityAreaSchema).max(maxEligibilityAreaSelection),
}).meta({ id: "BidBoardBusinessArea" });

/**
 * 관심 지역을 확인하지 않은 워크스페이스는 행이 없다. 지역 없이 전국 공고를 펼치면 "내 시장"이 아닌 공고에 맞춤 금액이
 * 붙는다(PDR-0001: 지역은 사용자가 정한다). `areaBasis=business`로 요청하면 관심 지역을 읽지 않고 사업장 지역으로 고르므로
 * `unconfirmed`가 나오지 않는다. 이 갈래는 web이 그 query로 옮긴 다음 단계에서 지운다(#419, 응답이 strict라 옛 web 보호).
 */
export const myBidBoardV1ResponseSchema = z.discriminatedUnion("regionPreference", [
  z.strictObject({
    regionPreference: z.literal("confirmed"),
    asOf: instantTextSchema,
    /** 이 날짜 KST 0시 전에 마감하는 공고만 실었다 — 오늘부터 30일, 사실상 열린 공고 전부다. */
    closesBeforeDate: kstDateTextSchema,
    rule: bidPositionRuleSchema,
    marketPick: bidBoardMarketPickSchema,
    // `include=morning-habit`으로 요청할 때만 싣는다. 결정 시각과 근거는 공고와 무관해 머리에 한 번 싣는다.
    morningHabit: morningHabitMethodSchema.optional(),
    // `firm`으로 요청할 때만 싣는다. 둘러보기는 관심 지역을 보지 않으므로 늘 이 갈래다.
    browse: bidBoardBrowseSchema.optional(),
    // `areaBasis=business`로 요청할 때만 싣는다. 그때는 관심 지역 대신 사업장마다의 지역으로 공고를 골라 늘 이 갈래다(#419).
    businessAreas: z.array(bidBoardBusinessAreaSchema).max(maxRegisteredBusinesses).optional(),
    // `include=learned-pick`으로 요청할 때만 싣는다.
    learnedPick: bidBoardLearnedPickSchema.optional(),
    // 서버가 열린 공고 목록을 쪽 상한(200건 × 5쪽)까지 따라 읽고 하한율로 거른 결과다.
    rows: z.array(bidBoardRowSchema).max(1000),
    // 쪽 상한에 닿아 늦게 마감하는 공고 일부를 읽지 못했다. 빠졌다는 사실은 화면이 말해야 한다. 쪽 나눔 요청은 늘 false다.
    truncated: z.boolean(),
    // `page=deadline-groups`로 요청할 때만 싣는다.
    page: bidBoardPageSchema.optional(),
  }),
  z.strictObject({
    regionPreference: z.literal("unconfirmed"),
    asOf: instantTextSchema,
    rows: z.array(bidBoardRowSchema).max(0),
  }),
]).meta({ id: "MyBidBoardV1Response" });

export type MyBidBoardV1Response = z.infer<typeof myBidBoardV1ResponseSchema>;
export type BidBoardRowWire = z.infer<typeof bidBoardRowSchema>;
export type BidBoardMarketCellWire = z.infer<typeof bidBoardMarketCellSchema>;
export type BidBoardMarketPickWire = z.infer<typeof bidBoardMarketPickSchema>;
export type BidBoardBrowseWire = z.infer<typeof bidBoardBrowseSchema>;
export type BidBoardBusinessAreaWire = z.infer<typeof bidBoardBusinessAreaSchema>;
export type BidBoardLearnedPickWire = z.infer<typeof bidBoardLearnedPickSchema>;
export type BidBoardLearnedPickCellWire = z.infer<typeof bidBoardLearnedPickCellSchema>;
export type BidBoardLearnedFirmCellWire = z.infer<typeof bidBoardLearnedFirmCellSchema>;
export type BidBoardAmountAccessWire = z.infer<typeof bidBoardAmountAccessSchema>;
export type AmountWithheldReason = z.infer<typeof amountWithheldReasonSchema>;
export type LearnedPickFallbackReason = z.infer<typeof learnedPickFallbackReasonSchema>;
export type BusinessValueWire = z.infer<typeof businessValueSchema>;
export type BusinessValueMethod = z.infer<typeof businessValueMethodSchema>;
export type BidBoardBusinessValueWire = z.infer<typeof bidBoardBusinessValueSchema>;
export type BidBoardValueCellWire = z.infer<typeof bidBoardValueCellSchema>;
export type BidBoardBusinessCellWire = z.infer<typeof bidBoardBusinessCellSchema>;
export type BidBoardNationalReasonWire = z.infer<typeof bidBoardNationalReasonSchema>;
export type BidBoardPageWire = z.infer<typeof bidBoardPageSchema>;
