/**
 * @module 책임: 계정 몫 지역 응답 — 내 지역 목록(`getMyAreasOverview`)과 지역 하나의 내 사업장 성적(`getMyAreaRecord`) — 을 소유한다.
 */
import { z } from "zod";

import { nonNegativeCountSchema } from "../../../../atoms/count";
import { positiveBigintTextSchema } from "../../../../atoms/identifier";
import { instantTextSchema } from "../../../../atoms/instant";
import { maxEligibilityAreaSelection } from "../../../../values/eligibility-area";
import { percentagePointDifferenceWireSchema } from "../../../../values/rate";
import { areaAboveFloorFigureSchema, areaMetaSchema, areaReferenceSchema } from "../../analysis/areas/area-market.resource";

/** 계정에 등록할 수 있는 사업장 수보다 넉넉한 상한이다. */
const maxBusinesses = 200;

/**
 * 내 지역 하나다. 숫자는 조건 없는 고정 기간 요약(`eligibility_area_period_summary`)이라 전국 탭의 같은 지역 줄과 같다. `openCount`는 지금
 * 열린 이 지역 공고 수이고 `businessIds`는 이 지역을 넣을 수 있는 내 사업장이다.
 */
export const myAreaRowSchema = z.strictObject({
  reference: areaReferenceSchema,
  auctionCount: nonNegativeCountSchema,
  aboveFloorPp: areaAboveFloorFigureSchema,
  openCount: nonNegativeCountSchema,
  businessIds: z.array(positiveBigintTextSchema).min(1).max(maxBusinesses),
}).meta({ id: "MyAreaRow" });

/**
 * 내 지역 목록이다. 내 지역은 계정 사업장의 참가제한지역 합집합이고 넣을 공고·결과와 같은 규칙(지난 12달 투찰 지역, 없으면 운영자가 정한
 * 지역)이다. 지역이 정해지지 않은 사업장도 `businesses`에 `unset`으로 남아 화면이 그 사업장을 말할 수 있다. 지역은 공고 많은 순이다.
 * `meta`는 표본 수 대신 지역 줄마다 공고 수를 싣는다.
 */
export const myAreasOverviewV1ResponseSchema = z.strictObject({
  businesses: z.array(z.strictObject({
    businessId: positiveBigintTextSchema,
    areaSource: z.enum(["past-bids", "operator", "unset"]),
  })).max(maxBusinesses),
  areas: z.array(myAreaRowSchema).max(maxEligibilityAreaSelection),
  meta: areaMetaSchema.omit({ sampleCount: true }),
}).meta({ id: "MyAreasOverviewV1Response" });

/** 한 사업장의 이 지역 투찰 줄 상한이다. 한 업체가 한 지역에 12달 넣는 공고는 수백 건 안이다. */
export const maxMyAreaBids = 2_000;

/**
 * 내가 넣은 공고 하나다. `aboveFloorPp`는 내 투찰을 그 공고의 기초금액 축으로 옮긴 값 − 하한선(%p)이고, 지역 분포 그림과 같은 축이라
 * "내 넣은 자리" 점으로 겹친다. 그 공고의 하한선과의 차를 mart가 셀 수 없었으면(예정가격을 기초금액 축으로 옮길 수 없는 공고) null이다.
 * 한 업체가 한 공고에 여럿 냈으면 순위가 가장 좋은 투찰 하나다.
 */
export const myAreaBidSchema = z.strictObject({
  auctionId: positiveBigintTextSchema,
  openedAt: instantTextSchema,
  aboveFloorPp: percentagePointDifferenceWireSchema.nullable(),
  won: z.boolean(),
}).meta({ id: "MyAreaBid" });

/** 넣은 사업장 하나다. 고른 기간·조건에 이 지역 공고를 한 번도 넣지 않은 사업장은 싣지 않는다. */
export const myAreaRecordRowSchema = z.strictObject({
  businessId: positiveBigintTextSchema,
  enteredCount: nonNegativeCountSchema,
  wonCount: nonNegativeCountSchema,
  bids: z.array(myAreaBidSchema).max(maxMyAreaBids),
}).meta({ id: "MyAreaRecordRow" });

/** `meta.sampleCount`는 계정 사업장이 하나라도 넣은 이 지역 공고 수다(사업장 둘이 같은 공고에 넣었으면 한 번). */
export const myAreaRecordV1ResponseSchema = z.strictObject({
  area: areaReferenceSchema,
  rows: z.array(myAreaRecordRowSchema).max(maxBusinesses),
  meta: areaMetaSchema,
}).meta({ id: "MyAreaRecordV1Response" });

export type MyAreaRow = z.infer<typeof myAreaRowSchema>;
export type MyAreasOverviewV1Response = z.infer<typeof myAreasOverviewV1ResponseSchema>;
export type MyAreaBid = z.infer<typeof myAreaBidSchema>;
export type MyAreaRecordRow = z.infer<typeof myAreaRecordRowSchema>;
export type MyAreaRecordV1Response = z.infer<typeof myAreaRecordV1ResponseSchema>;
