/**
 * @module 책임: 학교 상세 `이 학교에서 내 성적`(`getMyOrganizationRecord`)의 개인 응답 — 사업장마다 넣은 공고 수·낙찰 수와 그 근거 — 을 소유한다.
 */
import { z } from "zod";

import { kstMonthTextSchema } from "../../../atoms/calendar";
import { nonNegativeCountSchema } from "../../../atoms/count";
import { positiveBigintTextSchema } from "../../../atoms/identifier";
import { instantTextSchema } from "../../../atoms/instant";
import { maxRegisteredBusinesses } from "../me/business.resource";

/**
 * 사업장 하나다. 원본 업체로 이어지지 않은 사업장은 `linked`가 거짓이고 셈이 0이다 — 0을 "안 넣음"으로 읽지 않게 한다. 화면은 넣은
 * 사업장(`enteredCount` > 0)만 그린다. `wonCount`는 장부의 낙찰(관측된 낙찰 결정, 없으면 하한 위 최저)과 같은 판정이다.
 */
export const myOrganizationRecordBusinessSchema = z.strictObject({
  businessId: positiveBigintTextSchema,
  linked: z.boolean(),
  enteredCount: nonNegativeCountSchema,
  wonCount: nonNegativeCountSchema,
}).meta({ id: "MyOrganizationRecordBusiness" });

/**
 * 이 학교에서 내 사업장들의 성적이다. 기관 장부(`getOrganizationAuctionLedger`)를 사업장마다 센 것이라 같은 화면의 지난 공고 표와 수가
 * 같다. `totals`는 사업장 합이 아니라 공고 수다 — 두 사업장이 같은 공고에 넣었으면 한 번이다. 근거(AGENTS 7)는 장부와 같다.
 */
export const myOrganizationRecordV1ResponseSchema = z.strictObject({
  businesses: z.array(myOrganizationRecordBusinessSchema).max(maxRegisteredBusinesses),
  totals: z.strictObject({ enteredCount: nonNegativeCountSchema, wonCount: nonNegativeCountSchema }),
  meta: z.strictObject({
    asOf: instantTextSchema,
    calculationVersion: z.string().min(1).max(32),
    window: z.strictObject({ fromMonth: kstMonthTextSchema, throughMonth: kstMonthTextSchema }),
    /** 회차 요약 활성 build다. 활성 build가 없으면 null이고 셈이 모두 0이다. */
    roundSummaryBuildId: positiveBigintTextSchema.nullable(),
  }),
}).meta({ id: "MyOrganizationRecordV1Response" });

export type MyOrganizationRecordV1Response = z.infer<typeof myOrganizationRecordV1ResponseSchema>;
