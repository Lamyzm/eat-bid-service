/**
 * @module 책임: 최근 넣은 지역(`listMyRecentBidAreas`)의 공개 응답 — 고른 사업장들이 지난 석 달 넣은 공고를 참가제한지역마다 센 수, 센 창, 근거 —
 * 을 소유한다(#1246).
 */
import { z } from "zod";

import { nonNegativeCountSchema } from "../../../atoms/count";
import { positiveBigintTextSchema } from "../../../atoms/identifier";
import { instantTextSchema } from "../../../atoms/instant";
import { eligibilityAreaSchema } from "../../../values/eligibility-area";
import { martBuildLineageSchema } from "../../../values/mart-lineage";
import { maxRegisteredBusinesses } from "./business.resource";

/** 싣는 지역 수다. 넣을 공고 `참가 제한 지역` 칸이 여섯을 보인다. `최근 넣은` 칩은 화면이 이 목록에서 자른다. */
export const maxRecentBidAreas = 6;

/**
 * 고른 사업장들이 창 안에 넣은 공고를 참가제한지역마다 센 **서로 다른 공고 수**다. 많은 순(같으면 코드 순) 앞 여섯이다.
 *
 * - "넣은 공고"는 그 사업장 업체의 투찰이 개찰 명단에 있는 공고다(결과 장부와 같은 정의). 창은 개찰 시각 기준 지난 90일이다.
 * - 공고 하나가 지역 여럿에 열렸으면 지역마다 1이다. 그래서 지역끼리 더하면 공고 수보다 크다. 같은 공고에 사업장 둘이 넣어도 1이다.
 * - 원본 업체로 이어지지 않은 사업장은 명단 기록이 없어 세지 않고 `linked`가 거짓이다. 기록이 없으면 빈 목록이다.
 * - 내 기록이라 이용권과 상관없이 같다.
 * - 근거(AGENTS 7): 넣은 공고는 업체 회차 mart(`firmRoundBuild`), 공고의 지역은 참가제한지역 회차 mart(`eligibilityRoundBuild`)의 활성 build에서
 *   읽는다. 그 build 뒤에 개찰한 공고는 다음 build에 든다.
 */
export const myRecentBidAreasV1ResponseSchema = z.strictObject({
  areas: z.array(z.strictObject({ area: eligibilityAreaSchema, count: nonNegativeCountSchema })).max(maxRecentBidAreas),
  window: z.strictObject({ openedFrom: instantTextSchema, openedBefore: instantTextSchema }),
  businesses: z.array(z.strictObject({ businessId: positiveBigintTextSchema, linked: z.boolean() })).max(maxRegisteredBusinesses),
  meta: z.strictObject({
    asOf: instantTextSchema,
    calculationVersion: z.string().min(1).max(32),
    firmRoundBuild: martBuildLineageSchema,
    eligibilityRoundBuild: martBuildLineageSchema,
  }),
}).meta({ id: "MyRecentBidAreasV1Response" });

export type MyRecentBidAreasV1Response = z.output<typeof myRecentBidAreasV1ResponseSchema>;
