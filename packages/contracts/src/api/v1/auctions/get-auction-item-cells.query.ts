/** @module 책임: 공고 칸 요약 조회가 받는 참가제한지역 선택 입력을 검증한다. */
import { z } from "zod";

import { positiveBigintTextSchema } from "../../../atoms/identifier";

/**
 * 공고가 참가제한지역을 여럿 가지면 고른 지역의 칸을 센다. 비우면 그 공고의 첫 지역이다. 이 공고에 붙지 않은 지역 id는 서버가
 * 400으로 거절한다 — 다른 지역을 이 공고의 비교 칸처럼 보이게 두지 않는다.
 */
export const auctionItemCellsQuerySchema = z.strictObject({
  area: positiveBigintTextSchema.optional(),
}).meta({ id: "AuctionItemCellsQuery" });

export type AuctionItemCellsQuery = z.output<typeof auctionItemCellsQuerySchema>;
