/**
 * @module 책임: 학교 상세 머리·요약(`getOrganizationProfile`)의 공개 응답 — 기관, 지난 12달 공고의 참가제한지역, 공고 수·보통 참여·보통
 * 기초금액과 그 근거 — 을 소유한다.
 */
import { z } from "zod";

import { kstMonthTextSchema } from "../../../atoms/calendar";
import { nonNegativeCountSchema } from "../../../atoms/count";
import { instantTextSchema } from "../../../atoms/instant";
import { auctionOrganizationSchema } from "../../../resources/procurement/organization";
import { eligibilityAreaSchema } from "../../../values/eligibility-area";
import { martBuildLineageSchema } from "../../../values/mart-lineage";
import { moneyWireSchema } from "../../../values/money";

/** 한 기관이 한 해에 여는 공고의 참가제한지역 가짓수 상한이다. 시도 전체·시군구가 섞여도 몇 개를 넘지 않는다. */
export const maxOrganizationProfileAreas = 50;

/**
 * 지난 12달 이 기관 공고에 걸린 참가제한지역 하나와 그 지역이 걸린 공고 수다. 기관에는 지역 칸이 없다 — 학교가 어디 있는지가 아니라 공고가
 * 누구의 참가를 허용하는지라서 공고에서 모은다(AGENTS 6). 공고 많은 순이다.
 */
export const organizationProfileAreaSchema = z.strictObject({
  area: eligibilityAreaSchema,
  auctionCount: nonNegativeCountSchema,
}).meta({ id: "OrganizationProfileArea" });

/**
 * 요약 넷 가운데 공개 셋이다(내 몫은 `getMyOrganizationRecord`). 가운데 값은 아래쪽 가운데(`percentile_disc(0.5)`)라 늘 실제 공고 하나의
 * 값이다 — 심화 분석의 보통 참여와 같은 정의다. 셀 공고가 없으면 null이고 표본 수가 0이다.
 *
 * - `participants`: 명단 업체 수(한 업체의 여러 줄은 하나)다. 명단을 관측하지 못한 공고의 0은 "아무도 안 넣음"이 아니라 모름이라 뺀다(AGENTS 3).
 * - `baseAmount`: 기초금액이다.
 */
export const organizationProfileSummarySchema = z.strictObject({
  auctionCount: nonNegativeCountSchema,
  participants: z.strictObject({ median: nonNegativeCountSchema.nullable(), sampleCount: nonNegativeCountSchema }),
  baseAmount: z.strictObject({ median: moneyWireSchema.nullable(), sampleCount: nonNegativeCountSchema }),
}).meta({ id: "OrganizationProfileSummary" });

/**
 * 학교(구매기관) 하나의 머리와 요약이다. 학교는 기관 유형일 뿐이라 응답은 `Organization`이다(AGENTS 5). 주소는 싣지 않는다 — `core`에 기관
 * 주소를 관측해 둔 자리가 아직 없다.
 *
 * 창은 기관 장부(`getOrganizationAuctionLedger`)와 같은 "지난 12달"(이번 KST 달 포함, 개찰 KST 달)이고, 공고는 그 창에 개찰한 회차 요약의
 * 회차다. 회차 요약은 활성 build에 그 뒤 수집한 공고를 더한 것이다(ADR 0139) — 같은 화면의 지난 공고 표와 공고 수가 어긋나지 않는다. 근거(AGENTS 7): 산출 시각, 창, 읽은 build 계보 둘
 * (회차 요약, 참여 업체 수를 읽은 참가제한지역 회차 mart). 활성 build가 없으면 계보가 null이고 요약이 0이다.
 */
export const organizationProfileV1ResponseSchema = z.strictObject({
  organization: auctionOrganizationSchema,
  eligibilityAreas: z.array(organizationProfileAreaSchema).max(maxOrganizationProfileAreas),
  summary: organizationProfileSummarySchema,
  meta: z.strictObject({
    asOf: instantTextSchema,
    window: z.strictObject({ fromMonth: kstMonthTextSchema, throughMonth: kstMonthTextSchema }),
    roundSummaryBuild: martBuildLineageSchema,
    eligibilityRoundBuild: martBuildLineageSchema,
  }),
}).meta({ id: "OrganizationProfileV1Response" });

export type OrganizationProfileV1Response = z.infer<typeof organizationProfileV1ResponseSchema>;
