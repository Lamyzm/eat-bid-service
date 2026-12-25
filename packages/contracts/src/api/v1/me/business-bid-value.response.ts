/** @module 책임: 등록 사업장 하나가 eaT 공고 하나에 넣을 값 응답(공고 머리·학습 맞춤 한 장 또는 값을 못 내는 까닭)을 소유한다. */
import { businessValueModelsSchema } from "./value-models.response";
import { z } from "zod";

import { bidBoardLearnedFirmCellSchema, bidBoardRowSchema, businessValueSchema } from "./bid-board.response";

/**
 * 사이드 패널 머리에 보일 공고 한 줄이다. 오늘 투찰 행과 같은 관측이라 같은 family에서 고른다(AGENTS 16). 공고번호는 eaT 화면에서
 * 읽은 값과 같은 표기다.
 */
export const businessBidValueAuctionSchema = bidBoardRowSchema.pick({
  auctionId: true,
  displayBidNo: true,
  organizationLabel: true,
  floorRate: true,
  closesAt: true,
}).safeExtend({
  // `include=auction-context`로 요청할 때만 싣는다(#982). 패널 확인표가 값이 붙은 공고를 이름으로 대게 한다. 상세를 아직 따지지 않은
  // 공고는 null이다 — 비었다고 지어 넣지 않는다(AGENTS 3).
  title: bidBoardRowSchema.shape.title.optional(),
}).meta({ id: "BusinessBidValueAuction" });

/**
 * 확장이 받는 값 칸이다. 넣을 공고의 사업장 칸(`businessValueSchema`)에, 받아야 정해지는 값(`not-received`, ADR 0147)을 더했다. 그 상태는
 * `include=not-received`를 보낸 확장에만 내고, 보내지 않은 확장에는 `not-computed`로 낸다.
 */
export const openedBusinessValueSchema = z.discriminatedUnion("state", [
  ...businessValueSchema.options,
  z.strictObject({ state: z.literal("not-received") }),
]).meta({ id: "OpenedBusinessValue" });

/**
 * 셋을 상태로 가른다. 확장이 공고를 못 알아본 것(열린 공고 중 그 번호가 없음), 이 사업장이 값을 받지 않는 것(학습 맞춤 스위치가
 * 다른 업체에 켜졌거나 꺼짐, 등록이 원본 업체로 이어지지 않음, 그 공고를 이 워크스페이스의 시장 자리가 맡지 않음 — ADR 0071 결정 9),
 * 값을 따져 본 것이다. 배정의 까닭을 따로 싣는 갈래는 확장 패널이 그 상태를 아는 판과 함께 opt-in으로 더한다(#271). 따져 본 결과가 null이면 이 공고는 값을 만들지
 * 않는 공고다 — 하한율이 90이 아니거나 기초금액이 아직 관측되지 않았다(ADR 0076 결정 1). 학습 칸의 `not-applicable`도 값이 없다.
 * 값을 못 내는 까닭을 "값 없음"으로 뭉치지 않아야 화면이 사업장 문제와 공고 문제를 다르게 말한다.
 */
export const businessBidValueV1ResponseSchema = z.discriminatedUnion("state", [
  z.strictObject({ state: z.literal("auction-not-found") }),
  z.strictObject({ state: z.literal("business-not-enabled"), auction: businessBidValueAuctionSchema }),
  z.strictObject({
    state: z.literal("evaluated"),
    auction: businessBidValueAuctionSchema,
    value: bidBoardLearnedFirmCellSchema.nullable(),
  }),
  // `include=business-value`로 요청할 때만 낸다(#533). 넣을 공고의 `businessValues` 칸과 같은 판정이라 두 화면이 같은 값을 보인다.
  // 요청하지 않은 옛 확장은 위 두 갈래로 같은 판정을 받는다 — 새 state를 모르는 확장이 응답을 통째로 거부하지 않게 한다.
  z.strictObject({
    state: z.literal("valued"),
    auction: businessBidValueAuctionSchema,
    value: openedBusinessValueSchema,
    // `include=value-models`로 요청할 때만 싣는다(ADR 0124). 이 사업장의 이번 달 선정과 모델별 이 공고 값·최근 6개월 성적이고,
    // 업체로 이어지지 않았거나 재료를 읽지 못했으면 null이다.
    valueModels: businessValueModelsSchema.nullable().optional(),
  }),
]).meta({ id: "BusinessBidValueV1Response" });

export type BusinessBidValueV1Response = z.infer<typeof businessBidValueV1ResponseSchema>;
export type OpenedBusinessValueWire = z.infer<typeof openedBusinessValueSchema>;
export type BusinessBidValueAuctionWire = z.infer<typeof businessBidValueAuctionSchema>;
