/** @module 책임: 공고 하나 조회(`findAuction`)가 opt-in으로 더 싣는 칸의 query 계약을 소유한다. */
import { z } from "zod";

/**
 * 공고 하나에 더 실을 것이다. `rebid`는 이 회차를 잇는 재공고(#1245), `item-reading`은 공고 글에서 읽어 낸 품목(ADR 0135)이다. 한 값도 배열로 편다.
 * 보내지 않는 옛 web은 query 없이 그대로 받는다.
 */
export const FIND_AUCTION_INCLUDES = ["rebid", "item-reading"] as const;

export const findAuctionQuerySchema = z.strictObject({
  include: z.preprocess(
    (value) => (value === undefined ? undefined : Array.isArray(value) ? value : [value]),
    z.array(z.enum(FIND_AUCTION_INCLUDES)).min(1).max(FIND_AUCTION_INCLUDES.length),
  ).optional(),
}).optional().meta({ id: "FindAuctionQuery" });
