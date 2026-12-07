/** @module 책임: 확장이 사용자 eaT 세션에서 읽어 보내는 공고 하나의 관측(eaT 판정·넣은 금액) command와 그 응답 모양을 소유한다. */
import { z } from "zod";

import { eatBidNumberTextSchema } from "../../../atoms/eat-bid-number";
import { moneyWireSchema } from "../../../values/money";

/** eaT 판정 사유 글의 상한이다. 실측 문구는 50자 안이지만 eaT가 문구를 늘려도 관측을 버리지 않을 만큼 둔다. */
export const maxEatBidLimitReasonLength = 500;

/**
 * eaT가 로그인한 업체에게 낸 "넣을 수 있음" 판정이다(`ds_eftInfo.BID_ABLE_YN`·`BID_LIMIT_RES`). 넣을 수 있으면 사유가 없다 — eaT는
 * 빈 글자를 주고 확장이 그것을 지운다. 못 넣으면 사유는 eaT가 쓴 글 그대로이고, 비었으면 null이다. 사유 글은 해석하지 않고
 * 남긴다 — 문구를 우리 범주로 접으면 eaT가 문구를 바꿀 때 우리가 정의를 소유하게 된다.
 */
export const eatBidAbilitySchema = z.discriminatedUnion("able", [
  z.strictObject({ able: z.literal(true) }),
  z.strictObject({
    able: z.literal(false),
    reason: z.string().trim().min(1).max(maxEatBidLimitReasonLength).nullable(),
  }),
]).meta({ id: "EatBidAbility" });

/**
 * 확장이 eaT 공고 상세(`EPTM300M02`·`EPTM301M02`)에서 읽은 것이다(ADR 0078 결정 7, #272).
 *
 * - `bidNo`: 화면의 공고번호-차수. 정체성이 아니라 열린 공고를 찾는 조회 키다(AGENTS 2).
 * - `submittedAmount`: eaT가 그 업체의 투찰로 가진 입찰금액(`ds_eftInfo.EFT_ALL_AMT`)이다. 아직 안 넣었으면 null이다. 사용자가
 *   금액 칸에 치는 중인 값(제출 전)이 아니다 — 그 값은 저장하지 않는다.
 *
 * eaT 응답 원문, 사업자번호, 업체 이름은 싣지 않는다. 누구의 관측인지는 경로의 등록 사업장 id와 세션이 말한다.
 */
export const recordBusinessEatObservationCommandSchema = z.strictObject({
  bidNo: eatBidNumberTextSchema,
  ability: eatBidAbilitySchema,
  submittedAmount: moneyWireSchema.nullable(),
}).meta({ id: "RecordBusinessEatObservationCommand" });

/**
 * `recorded`는 관측을 남겼다는 뜻이다. 같은 내용을 다시 보내도 줄은 늘지 않는다. `auction-not-found`는 열린 공고 가운데 그 번호가
 * 정확히 하나가 아니어서 남기지 않았다는 뜻이다 — 공고에 이어지지 않는 관측은 번호 글자로 저장하지 않는다(AGENTS 2·3).
 */
export const recordBusinessEatObservationV1ResponseSchema = z.discriminatedUnion("state", [
  z.strictObject({ state: z.literal("recorded") }),
  z.strictObject({ state: z.literal("auction-not-found") }),
]).meta({ id: "RecordBusinessEatObservationV1Response" });

export type EatBidAbilityWire = z.infer<typeof eatBidAbilitySchema>;
export type RecordBusinessEatObservationCommand = z.infer<typeof recordBusinessEatObservationCommandSchema>;
export type RecordBusinessEatObservationV1Response = z.infer<typeof recordBusinessEatObservationV1ResponseSchema>;
