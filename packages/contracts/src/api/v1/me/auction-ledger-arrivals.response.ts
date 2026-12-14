/** @module 책임: 결과 화면 `내 공고`의 바뀐 줄(보낸 회차 요약 build 뒤 결과가 바뀐 공고 × 사업장 키) 공개 응답을 소유한다. */
import { z } from "zod";

import { positiveBigintTextSchema } from "../../../atoms/identifier";
import { instantTextSchema } from "../../../atoms/instant";

/** 한 번에 돌려주는 바뀐 줄의 상한이다. 넘으면 `reload`다. 다시 읽기(`ids`)도 같은 수까지 받는다. */
export const maxMyAuctionLedgerArrivals = 100;

/**
 * **키만 준다.** 결과 탭은 새 줄보다 `명단 대기 → 결과`로 바뀐 줄이 대부분이라, 줄 존재가 아니라 줄의 회차 상태(명단 revision·결과 발행)를
 * 보낸 build와 비교한다. 화면은 받은 키의 공고 id로 장부를 `ids=`로 다시 읽어 같은 키의 줄을 바꿔 끼운다(없으면 더한다).
 *
 * `arrivedAt`은 그 공고의 결과가 화면에 처음 보인 시각(회차 요약 `result_visible_at`)이고 모르면 null이다. `throughBuildId`는 비교한 활성
 * 회차 요약 build라 다음 요청의 `sinceBuildId`다. `reload`는 비교할 수 없다는 뜻이다 — 보낸 build가 회수됐거나 처음 보는 build이거나,
 * 바뀐 줄이 상한보다 많다.
 */
export const myAuctionLedgerArrivalsV1ResponseSchema = z.discriminatedUnion("kind", [
  z.strictObject({
    kind: z.literal("rows"),
    ids: z.array(z.strictObject({
      auctionId: positiveBigintTextSchema,
      businessId: positiveBigintTextSchema,
      arrivedAt: instantTextSchema.nullable(),
    })).max(maxMyAuctionLedgerArrivals),
    throughBuildId: positiveBigintTextSchema,
    asOf: instantTextSchema,
  }),
  z.strictObject({ kind: z.literal("reload"), asOf: instantTextSchema }),
]).meta({ id: "MyAuctionLedgerArrivalsV1Response" });

export type MyAuctionLedgerArrivalsV1Response = z.infer<typeof myAuctionLedgerArrivalsV1ResponseSchema>;
