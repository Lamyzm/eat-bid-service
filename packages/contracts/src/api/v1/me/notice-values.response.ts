/**
 * @module 책임: 넣을 공고 보이는 쪽 값(`getMyNoticeValues`)의 공개 응답 — 공고마다 전국 규칙 값, 사업장마다 값 칸, 표 한 칸에 보일 값(`summary`),
 * 카드의 방식별 값(opt-in), 근거 — 을 소유한다(PDR-0038 결정 4, #1246).
 *
 * 값 고르는 순서는 확장(`getMyBusinessBidValue`)과 넣을 공고(`getMyBidBoard`)의 사업장 값 칸과 같다. 다른 점은 지역으로 막지 않는 것이다 — 전국
 * 목록에서 사업장 지역 밖 공고도 확장과 같은 값을 낸다(#530).
 */
import { z } from "zod";

import { positiveBigintTextSchema } from "../../../atoms/identifier";
import { instantTextSchema } from "../../../atoms/instant";
import { martBuildLineageSchema } from "../../../values/mart-lineage";
import { bidBoardNationalReasonSchema, businessValueMethodSchema, learnedPositionSchema } from "./bid-board.response";
import { maxRegisteredBusinesses } from "./business.resource";
import { businessValueModelsSchema } from "./value-models.response";

/** 한 번에 묻는 공고 수의 상한이다. 넣을 공고 한 쪽(100줄)이다. */
export const maxNoticeValueIds = 100;

/**
 * 값이 없는 까닭이다. 화면이 서로 다르게 그리도록 나눈다(#1246 필수 6).
 *
 * - `floor-rate-excluded`: 하한율이 값을 내는 하한율(90%)이 아닌 공고(지금은 88%)다. 공개 정책이라 이용권과 상관없이 같고 화면은 `–`다
 *   (ADR 0089 결정 7). 공고 전체의 사실이라 그 줄의 사업장 칸과 전국 값이 모두 이것이다.
 * - `no-pass`: 계정 이용권 없음(ADR 0089 결정 1). 이용권이 없으면 하한율 90% 공고는 값이 있든 없든 모두 이것이라 값 유무를 드러내지 않는다.
 * - `not-computed`: 기다리면 오는 값이다(기초금액·참여 수·하한율 미관측, 이용권 판정 실패).
 * - `not-offered`: 하한율 90% 공고인데 값 고르기가 서지 않는다(참여 수가 규칙 아래). 88%의 `–`와 다른 말이다.
 * - `not-opened`: 한 계정의 사업장끼리 값을 나눠 공고를 열어야 정해지는 값이다(ADR 0142). `include=not-opened`를 보내지 않으면 `not-computed`로 낸다.
 */
export const NOTICE_VALUE_ABSENT_REASONS = ["floor-rate-excluded", "no-pass", "not-computed", "not-offered", "not-opened"] as const;

/**
 * 사업장 하나의 값 칸이다. 넣을 공고 `BidBoardValueCell`에서 지역 갈래(`out-of-area`·`not-receiving`)를 뺀 꼴이다 — 이 operation은 지역으로
 * 막지 않는다. 전국 규칙 값이면 물러선 까닭(`nationalReason`, 모르면 null)을 붙이고 화면은 그 사업장에 `전국 값` 표지를 단다.
 */
export const noticeValueCellSchema = z.discriminatedUnion("state", [
  z.strictObject({
    state: z.literal("value"),
    method: businessValueMethodSchema,
    position: learnedPositionSchema,
    nationalReason: bidBoardNationalReasonSchema.nullable(),
  }),
  z.strictObject({ state: z.literal("floor-rate-excluded") }),
  z.strictObject({ state: z.literal("no-pass") }),
  z.strictObject({ state: z.literal("not-computed") }),
  z.strictObject({ state: z.literal("not-offered") }),
  z.strictObject({ state: z.literal("not-opened") }),
]).meta({ id: "NoticeValueCell" });

/** 공고 하나의 전국 규칙 1순위 값(화면 `전국 값`)이다. 업체를 보지 않는 값이라 사업장 없는 계정도 받는다. */
export const noticeNationalValueSchema = z.discriminatedUnion("state", [
  z.strictObject({ state: z.literal("value"), position: learnedPositionSchema }),
  z.strictObject({ state: z.literal("floor-rate-excluded") }),
  z.strictObject({ state: z.literal("no-pass") }),
  z.strictObject({ state: z.literal("not-computed") }),
  z.strictObject({ state: z.literal("not-offered") }),
]).meta({ id: "NoticeNationalValue" });

/**
 * 표 한 칸에 보일 값이다. 값은 이것만 그리고 사업장 칸에서 다시 고르지 않는다. 빠진 사업장이 있다는 표시만 사업장 칸에서 읽는다.
 *
 * - 고른 사업장 가운데 하나라도 자기 값(전국 규칙이 아닌 값)이 있으면 전국 규칙 칸까지 포함한 값들이 하나면 `business`, 여럿이면 `business-range`
 *   (가장 낮은 값과 가장 높은 값, 화면 `사업장마다 다른 값`)다.
 *   아직 계산하지 못한 사업장(`businesses[].cell.state`가 `not-computed`)은 이 값에 들지 않는다. 그런 사업장이 있으면 화면은 이 값이 고른 사업장
 *   전부의 값이 아니라는 것을 그 칸을 보고 함께 보인다(#1323).
 * - 고른 사업장이 모두 전국 규칙 값을 받거나, 사업장이 없는 계정이면 `national`(화면 `전국 값` 표지)이다. 계산하지 못한 사업장이 있으면 자기 값이
 *   있는지 모르므로 `national`이 아니라 `none`(`not-computed`)이다.
 * - 값이 하나도 없으면 `none`과 까닭이다.
 */
export const noticeValueSummarySchema = z.discriminatedUnion("kind", [
  z.strictObject({ kind: z.literal("business"), position: learnedPositionSchema }),
  z.strictObject({ kind: z.literal("business-range"), low: learnedPositionSchema, high: learnedPositionSchema }),
  z.strictObject({ kind: z.literal("national"), position: learnedPositionSchema }),
  z.strictObject({ kind: z.literal("none"), reason: z.enum(NOTICE_VALUE_ABSENT_REASONS) }),
]).meta({ id: "NoticeValueSummary" });

export const noticeValueRowSchema = z.strictObject({
  auctionId: positiveBigintTextSchema,
  national: noticeNationalValueSchema,
  /** 고른 사업장마다(등록 순서) 값 칸이다. 사업장 없는 계정은 빈 배열이다. */
  businesses: z.array(z.strictObject({ businessId: positiveBigintTextSchema, cell: noticeValueCellSchema })).max(maxRegisteredBusinesses),
  summary: noticeValueSummarySchema,
  /** `include=value-models`에만 싣는다. 값을 받는 사업장마다 이번 달 선정과 방식별 이 공고 값·최근 6개월 성적이고, 보기만 한다(값 모델 장부 결정 4). */
  valueModels: z.array(businessValueModelsSchema).max(maxRegisteredBusinesses).optional(),
}).meta({ id: "NoticeValueRow" });

/**
 * 계정의 고른 사업장들(없으면 전부)이 보이는 쪽 공고마다 받을 값이다.
 *
 * - `rows`는 물은 공고 가운데 지금 열린 공고만 물은 순서대로 싣는다. 그 사이 마감·취소된 공고는 말없이 빠진다.
 * - 낸 값은 화면 장부(ADR 0068)에 남는다. 사업장 칸은 그 업체 줄, 전국 값은 계정 줄이다. 이용권이 없으면 낸 값이 없어 아무 줄도 남지 않는다.
 * - 근거(AGENTS 7): 산출 시각(장부의 기준 시각), 계산 판, 공고를 읽은 활성 열린 공고 build.
 */
export const myNoticeValuesV1ResponseSchema = z.strictObject({
  rows: z.array(noticeValueRowSchema).max(maxNoticeValueIds),
  businesses: z.array(z.strictObject({ businessId: positiveBigintTextSchema, linked: z.boolean() })).max(maxRegisteredBusinesses),
  meta: z.strictObject({
    asOf: instantTextSchema,
    calculationVersion: z.string().min(1).max(64),
    openAuctionSnapshotBuild: martBuildLineageSchema,
  }),
}).meta({ id: "MyNoticeValuesV1Response" });

export type NoticeValueCellWire = z.output<typeof noticeValueCellSchema>;
export type NoticeNationalValueWire = z.output<typeof noticeNationalValueSchema>;
export type NoticeValueSummaryWire = z.output<typeof noticeValueSummarySchema>;
export type NoticeValueRowWire = z.output<typeof noticeValueRowSchema>;
export type MyNoticeValuesV1Response = z.output<typeof myNoticeValuesV1ResponseSchema>;
