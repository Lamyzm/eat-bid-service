/** @module 책임: v2 일정 블록에 원천의 초 단위 게시 시각을 봉인된 바이트를 흔들지 않는 가산 필드로 싣는 계약을 소유한다. */
import { z } from "zod";

import { instantTextSchema } from "../../../atoms/instant";
import { normalizedAuctionScheduleSchema } from "../../v1/resources/schedule";

/**
 * `announcedAt`은 날짜만 있는 `PBANC_YMD`라 공고가 하루 중 언제 올라왔는지 말하지 못한다. 끝에서 끝까지 지연의
 * 시작점(ADR 0115 결정 1·2)에는 초 단위 등록 시각 `ds_info.FRST_REG_DT`가 필요해 `postedAt`으로 얹는다.
 * optional인 이유는 location v2와 같다 — 이 필드 전에 봉인된 v2 payload가 바이트 그대로 남아야 하므로
 * 키가 없는 것은 "관측하지 않은 parser version", null은 "원천이 비운 값"이다(ADR 0038).
 * 이 값이 정말 "게시 순간"인지는 측정(#634)이 가르며, 계약은 원천이 적은 시각이라는 사실만 담는다.
 */
export const normalizedAuctionScheduleV2Schema = normalizedAuctionScheduleSchema.safeExtend({
  postedAt: instantTextSchema.nullable().optional(),
}).meta({
  id: "NormalizedAuctionScheduleV2",
  description:
    "Nullable canonical UTC lifecycle instants plus, when the parser version observes it, the source registration instant of the announcement.",
});

export type NormalizedAuctionScheduleV2 = z.infer<typeof normalizedAuctionScheduleV2Schema>;
