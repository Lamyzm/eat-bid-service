/**
 * @module 책임: 지역 상세의 표 응답 — 학교 표(`listAreaOrganizations`)와 낙찰 업체 표(`listAreaWinners`) — 을 소유한다.
 */
import { z } from "zod";

import { nonNegativeCountSchema } from "../../../../atoms/count";
import { positiveBigintTextSchema } from "../../../../atoms/identifier";
import { instantTextSchema } from "../../../../atoms/instant";
import { areaMetaSchema, areaReferenceSchema } from "./area-market.resource";

/** 한 응답의 줄 상한이다. 화면이 "모두 보기"로 다 받는다(05 §5.6). 성수기 큰 지역도 학교 수천 곳 안이다. */
export const maxAreaTableRows = 5_000;

/**
 * 학교(구매기관) 하나다. 공고·낙찰 공고 수는 지금 기간·조건이고, `openCount`는 조건과 무관하게 지금 열린 이 지역 공고 중 이 기관의
 * 공고 수다. 이름은 관측 라벨일 뿐 키가 아니다(AGENTS 2).
 */
export const areaOrganizationRowSchema = z.strictObject({
  organizationId: positiveBigintTextSchema,
  label: z.string().min(1).max(256).nullable(),
  auctionCount: nonNegativeCountSchema,
  awardedCount: nonNegativeCountSchema,
  lastOpenedAt: instantTextSchema,
  openCount: nonNegativeCountSchema,
}).meta({ id: "AreaOrganizationRow" });

/** 공고 수 많은 순, 같으면 최근 개찰 순이다. */
export const areaOrganizationsV1ResponseSchema = z.strictObject({
  area: areaReferenceSchema,
  rows: z.array(areaOrganizationRowSchema).max(maxAreaTableRows),
  meta: areaMetaSchema,
}).meta({ id: "AreaOrganizationsV1Response" });

/**
 * 낙찰 업체 하나다. 실명은 최근 명단 라벨이고 고객 여부는 싣지 않는다(낙찰 업체 실명 공개, 고객 배정은 숨김). 낙찰 수 많은 순, 같으면
 * 최근 낙찰 순이다.
 */
export const areaWinnerRowSchema = z.strictObject({
  supplierPartyId: positiveBigintTextSchema,
  label: z.string().min(1).max(256).nullable(),
  wonCount: nonNegativeCountSchema,
  lastWonAt: instantTextSchema,
}).meta({ id: "AreaWinnerRow" });

export const areaWinnersV1ResponseSchema = z.strictObject({
  area: areaReferenceSchema,
  rows: z.array(areaWinnerRowSchema).max(maxAreaTableRows),
  meta: areaMetaSchema,
}).meta({ id: "AreaWinnersV1Response" });

export type AreaOrganizationRow = z.infer<typeof areaOrganizationRowSchema>;
export type AreaOrganizationsV1Response = z.infer<typeof areaOrganizationsV1ResponseSchema>;
export type AreaWinnerRow = z.infer<typeof areaWinnerRowSchema>;
export type AreaWinnersV1Response = z.infer<typeof areaWinnersV1ResponseSchema>;
