/** @module 책임: 공개 공고 V1 응답에 실리는 수명주기별 resource 조합을 소유한다. */
import { z } from "zod";

import { auctionClassificationSchema } from "../../../resources/procurement/classification";
import { publicAuctionIdentitySchema } from "../../../resources/procurement/identity";
import { auctionLocationSchema } from "../../../resources/procurement/location";
import { auctionOrganizationSchema } from "../../../resources/procurement/organization";
import { auctionPricingSchema } from "../../../resources/procurement/pricing";
import { auctionScheduleSchema } from "../../../resources/procurement/schedule";
import { auctionTermsSchema } from "../../../resources/procurement/terms";
import { positiveBigintTextSchema } from "../../../atoms/identifier";
import { itemReadingSchema } from "../../../values/item-reading";
import { auctionProvenanceSchema } from "../../../values/provenance";
import { auctionLatestObservationSchema } from "./latest-observation.resource";
import { auctionParticipationSchema } from "./participation.resource";

/**
 * 이 공고 회차를 잇는 재공고다(#1245 D7). 같은 기관의 회차 요약에서 이 회차를 앞 회차로 적은(`supersedes_attempt_id`) 회차를 찾는다. 공고번호는
 * 원천이 보인 꼴 그대로이고 관측하지 못했으면 null이다.
 */
export const auctionRebidSchema = z.strictObject({
  auctionId: positiveBigintTextSchema,
  displayBidNo: z.string().min(1).max(64).nullable(),
}).meta({ id: "AuctionRebid" });

// 공개 응답은 수명주기별 resource를 닫아 내부 source payload나 저장소 열이 우발적으로 노출되지 않게 한다.
export const auctionResourceSchema = z.strictObject({
  identity: publicAuctionIdentitySchema,
  organization: auctionOrganizationSchema.nullable(),
  schedule: auctionScheduleSchema,
  pricing: auctionPricingSchema,
  provenance: auctionProvenanceSchema,
  // 뒤 세 블록은 화면이 비교 코호트를 만드는 재료다. 어느 것도 관측되지 않은 회차가 실제로 있으므로
  // 블록째로 nullable이며, 그때 화면은 값을 지어내지 않고 "미확인"을 그린다(AGENTS 3).
  terms: auctionTermsSchema.nullable(),
  location: auctionLocationSchema.nullable(),
  classification: auctionClassificationSchema.nullable(),
  // 참여 수는 상세가 아니라 목록 스냅샷(mart)에서 오는 관측이라 core 해석 블록들과 계보가 다르다.
  // 목록에 아직 잡히지 않은 공고는 null이며 화면은 "참여 미확인"으로 그린다.
  participation: auctionParticipationSchema.nullable(),
  // 보여 주는 revision 뒤에 받은 관측이 발행에서 빠졌는지다. 판정은 core가 아니라 발행 원장에서 파생한 mart가
  // 하므로 계보가 core 블록들과 다르다(ADR 0061 결정 5).
  latestObservation: auctionLatestObservationSchema,
  // `include=rebid`로 물었을 때만 있다. 재공고가 없으면 null이고 화면은 재공고 단계를 그리지 않는다. 묻지 않은 응답은 이 key가 없는 옛 모양이다.
  rebid: auctionRebidSchema.nullable().optional(),
  // `include=item-reading`으로 물었을 때만 있다. eaT 품목 칸이 이미 다 말했거나 글이 품목을 말하지 않은 공고는 null이다. `classification`은 eaT 품목
  // 그대로이고 여기 값으로 채우지 않는다(ADR 0135 결정 1).
  itemReading: itemReadingSchema.nullable().optional(),
}).meta({ id: "EatbidApiV1Auction" });

export type AuctionResource = z.infer<typeof auctionResourceSchema>;
