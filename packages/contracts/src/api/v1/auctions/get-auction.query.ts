/** @module 책임: 공고 하나 조회(`findAuction`)가 opt-in으로 더 싣는 칸의 query 계약을 소유한다. */
import { z } from "zod";

/** 공고 하나에 더 실을 것이다. `rebid`는 이 회차를 잇는 재공고다(#1245). 보내지 않는 옛 web은 query 없이 그대로 받는다. */
export const findAuctionQuerySchema = z.strictObject({
  include: z.literal("rebid").optional(),
}).optional().meta({ id: "FindAuctionQuery" });
