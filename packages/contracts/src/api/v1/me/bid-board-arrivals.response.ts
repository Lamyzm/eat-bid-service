/** @module 책임: 넣을 공고의 바뀐 줄(앞 build에 없고 지금 활성 build에 있는 공고 id) 공개 응답을 소유한다. */
import { z } from "zod";

import { positiveBigintTextSchema } from "../../../atoms/identifier";
import { instantTextSchema } from "../../../atoms/instant";

/** 한 번에 돌려주는 바뀐 줄의 상한이다. 이보다 많으면 `reload`다 — 성수기 07시 한 회차에 800건이 들어온다(02-live-intake §2.3). */
export const maxBidBoardArrivals = 100;

/**
 * **id만 준다.** 값 칸은 화면 장부(ADR 0062·0068)를 남기는 목록 읽기를 거쳐야 하므로, 화면은 받은 id를 끼우는 순간 목록을 `ids=`로 한 번
 * 더 부른다 — 값이 장부 밖으로 새는 길을 만들지 않는다. `arrivedAt`은 그 공고가 화면에 처음 보인 시각(mart `first_visible_at`)이고 모르면
 * null이다. `throughBuildId`는 비교한 활성 build라 다음 요청의 `sinceBuildId`가 된다.
 *
 * `reload`는 비교할 수 없다는 뜻이다 — 보낸 build가 회수됐거나(보존 7일) 처음 보는 build이거나, 바뀐 줄이 상한보다 많다. 화면은 목록을
 * 갈아엎지 않고 `다시 읽기`를 띄운다.
 */
export const myBidBoardArrivalsV1ResponseSchema = z.discriminatedUnion("kind", [
  z.strictObject({
    kind: z.literal("rows"),
    ids: z.array(z.strictObject({ auctionId: positiveBigintTextSchema, arrivedAt: instantTextSchema.nullable() })).max(maxBidBoardArrivals),
    throughBuildId: positiveBigintTextSchema,
    asOf: instantTextSchema,
  }),
  z.strictObject({ kind: z.literal("reload"), asOf: instantTextSchema }),
]).meta({ id: "MyBidBoardArrivalsV1Response" });

export type MyBidBoardArrivalsV1Response = z.infer<typeof myBidBoardArrivalsV1ResponseSchema>;
