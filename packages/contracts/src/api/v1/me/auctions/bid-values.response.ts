/** @module 책임: 공고 하나에 계정의 등록 사업장마다 받을 값 칸을 한 번에 싣는 응답(`getMyAuctionBidValues`)을 소유한다. */
import { z } from "zod";

import { instantTextSchema } from "../../../../atoms/instant";
import { bidBoardBusinessCellSchema } from "../bid-board.response";
import { maxRegisteredBusinesses } from "../business.resource";
import { businessValueModelsSchema } from "../value-models.response";

/**
 * 칸은 넣을 공고의 사업장 값 칸(`include=business-cells`)과 같은 schema·같은 판정이다 — 두 화면이 같은 공고에 다른 값을 보이면 사장님은
 * 어느 값을 넣을지 모른다(ADR 0076 결정 6). 값을 받지 않는 사업장·지역 밖·하한 88% 공고(`not-offered`, 화면은 `–`)도 칸 하나로 싣는다.
 *
 * - `not-open`: 이 공고가 지금 열린 공고 스냅샷에 없다(마감 뒤·개찰 뒤, 아직 수집 전, 없는 id). 값을 내지 않는다 — 개찰 뒤 오른쪽 칸은
 *   결과(`getMyAuctionOutcome`)가 맡는다.
 * - `open`: 활성 등록 사업장마다 등록 순으로 한 칸이다. `computedAt`은 칸의 학습 맞춤 값을 만든 값 build의 산출 시각(화면 `어제 21:10
 *   계산`)이고 학습 값을 하나도 싣지 않았으면 null이다. `asOf`는 이 응답을 만든 시각이며 화면 장부(ADR 0068)에 같은 시각으로 남는다.
 */
export const myAuctionBidValuesV1ResponseSchema = z.discriminatedUnion("state", [
  z.strictObject({ state: z.literal("not-open") }),
  z.strictObject({
    state: z.literal("open"),
    cells: z.array(bidBoardBusinessCellSchema).max(maxRegisteredBusinesses),
    computedAt: instantTextSchema.nullable(),
    asOf: instantTextSchema,
    // `include=value-models`로 요청할 때만 싣는다(ADR 0124). 값을 받는 사업장마다 이번 달 선정과 모델별 이 공고 값·최근 6개월 성적이다.
    valueModels: z.array(businessValueModelsSchema).max(maxRegisteredBusinesses).optional(),
  }),
]).meta({ id: "MyAuctionBidValuesV1Response" });

export type MyAuctionBidValuesV1Response = z.infer<typeof myAuctionBidValuesV1ResponseSchema>;
