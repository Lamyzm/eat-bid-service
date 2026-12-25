/** @module 책임: 공고 하나에서 고른 사업장이 값을 받는 명령의 입력과, 사업장마다 받은 결과를 알리는 응답을 소유한다. */
import { z } from "zod";

import { positiveBigintTextSchema } from "../../../../atoms/identifier";
import { maxRegisteredBusinesses } from "../business.resource";

/** 값을 받을 사업장이다. 함께 보는 사업장은 한 번에 받는다. 이 계정의 등록 사업장이 아니면 요청 전체를 403으로 거절한다. */
export const receiveMyAuctionValuesCommandSchema = z.strictObject({
  businessIds: z.array(positiveBigintTextSchema).min(1).max(maxRegisteredBusinesses),
}).meta({ id: "ReceiveMyAuctionValuesCommand" });

/**
 * 값 자체는 싣지 않는다. 화면과 확장은 받은 뒤 원래 읽던 값 조회를 다시 읽는다 — 값을 두 응답이 말하면 두 화면의 값이 어긋날 자리가 하나 더 생긴다.
 *
 * `result`는 받은 뒤 그 사업장의 상태다. `received`가 아닌 넷은 값 조회가 말하는 까닭과 같다. 값을 읽지 못한 요청은 아무것도 정하지 않고 `not-computed`로 답하고,
 * 다시 누르면 받는다. 다른 계정이 값을 받았는지는 싣지 않는다.
 */
export const receiveMyAuctionValuesV1ResponseSchema = z.discriminatedUnion("state", [
  z.strictObject({ state: z.literal("not-open") }),
  z.strictObject({
    state: z.literal("open"),
    businesses: z.array(z.strictObject({
      businessId: positiveBigintTextSchema,
      result: z.enum(["received", "floor-rate-excluded", "no-pass", "not-computed", "not-offered"]),
    })).max(maxRegisteredBusinesses),
  }),
]).meta({ id: "ReceiveMyAuctionValuesV1Response" });

export type ReceiveMyAuctionValuesCommand = z.infer<typeof receiveMyAuctionValuesCommandSchema>;
export type ReceiveMyAuctionValuesV1Response = z.infer<typeof receiveMyAuctionValuesV1ResponseSchema>;
