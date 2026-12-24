/** @module 책임: 회차 명단을 특정 revision으로 고정하고 덧붙일 칸(추첨)을 고르는 공개 조회 입력을 검증한다. */
import { z } from "zod";
import { positiveBigintTextSchema } from "../../../atoms/identifier";

/**
 * 명단에 덧붙일 칸이다. 옛 web은 모르는 key가 든 응답을 통째로 버리므로 묻는 요청에만 싣는다(time-and-value-contracts §7).
 * - `draw` 다시 보기의 재료다. 줄마다 업체가 고른 예비가격 번호(`drawNumbers`)와 하한미달 여부(`belowFloor`), 응답에 예비가격 후보·예정가격·하한
 *   (`draw`)이 더해진다. 명단 공개 전에는 상태만 온다(ADR 0134).
 */
export const AUCTION_ROSTER_INCLUDES = ["draw"] as const;

// revision을 지정하면 이후 원본 재관측이 생겨도 그 명단을 읽는다. 미지정은 현행 공고 조회와 같은 최신 revision이다.
export const auctionRosterQuerySchema = z.strictObject({
  revisionId: positiveBigintTextSchema.optional(),
  include: z.preprocess(
    (value) => (value === undefined ? undefined : Array.isArray(value) ? value : [value]),
    z.array(z.enum(AUCTION_ROSTER_INCLUDES)).min(1).max(AUCTION_ROSTER_INCLUDES.length),
  ).optional(),
}).default({});
