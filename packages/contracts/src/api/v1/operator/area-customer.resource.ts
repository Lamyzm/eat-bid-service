/**
 * @module 책임: 운영자가 지역마다 지금 고객 사업장이 몇 곳인지, 고객 한 명의 사업장이 어느 지역에 드는지 볼 때 받는 공개 표현을 소유한다
 * (#1435, ADR 0146 결정 7).
 *
 * 받을 수와 다른 고객의 수는 운영자 응답에만 싣는다. 고객 화면의 응답은 이 schema를 가져다 쓰지 않는다(PDR-0044 결정 5).
 */
import { z } from "zod";

import { businessNumberTextSchema } from "../../../atoms/business-number";
import { kstMonthTextSchema } from "../../../atoms/calendar";
import { nonNegativeCountSchema } from "../../../atoms/count";
import { positiveBigintTextSchema } from "../../../atoms/identifier";
import { instantTextSchema } from "../../../atoms/instant";
import { eligibilityAreaSchema, maxEligibilityAreaSelection } from "../../../values/eligibility-area";
import { martBuildLineageSchema } from "../../../values/mart-lineage";
import { maxRegisteredBusinesses } from "../me/business.resource";
import { areaCapacitySchema } from "./area-capacity.resource";
import { operatorCustomerNameSchema } from "./customer.resource";

/**
 * 지난 투찰을 센 창과 근거다(AGENTS 7). 창은 이번 KST 달을 포함한 12달이고 끝은 `asOf`다. 넣은 공고는 업체 회차 mart, 지역은 참가제한지역 회차
 * mart의 활성 build에서 읽으므로 그 build 뒤에 개찰한 공고는 다음 build에 든다. 두 build 가운데 하나라도 `buildId`가 null이면 지난 투찰을 읽지 못한
 * 응답이고, 그때 `most-bid`가 아닌 출처를 "투찰 기록이 없다"고 읽으면 안 된다.
 */
export const operatorAreaCustomerMetaSchema = z.strictObject({
  asOf: instantTextSchema,
  window: z.strictObject({ fromMonth: kstMonthTextSchema, throughMonth: kstMonthTextSchema }),
  calculationVersion: z.string().min(1).max(32),
  firmRoundBuild: martBuildLineageSchema,
  eligibilityRoundBuild: martBuildLineageSchema,
}).meta({ id: "OperatorAreaCustomerMeta" });

/**
 * 사업장의 자리를 무엇으로 정했는지다. `most-bid`는 창 안에서 가장 많이 넣은 참가제한지역, `operator`는 운영자가 고른 지역, `unknown`은 어느 지역에도 세지
 * 못한 것이다. 시군구로 나누는 시도의 `전체` 지역은 자리로 세지 않으므로, 그런 공고에만 넣었거나 그 지역만 고른 사업장도 `unknown`이다. 시도 하나를 한
 * 자리로 세는 시도(서울, 부산 등 여덟 곳)를 다른 지역과 함께 연 공고에만 넣은 사업장도 그렇다. 넣을 공고의 지역 출처(`past-bids`·`operator`·`unset`)는
 * `전체`도 지역으로 쓰는 다른 규칙이라 값을 나눠 쓰지 않는다.
 */
export const operatorSeatAreaSourceSchema = z.enum(["most-bid", "operator", "unknown"]).meta({ id: "OperatorSeatAreaSource" });

/**
 * 창 안에 넣은 공고 수다. 자리로 세지 않는 시도 전체 제한 공고도 든다. 사업자번호를 업체 하나로 잇지 못했거나 지난 투찰을 읽지 못했으면 null이고, 그것은
 * 넣은 적이 없다는 뜻이 아니다.
 */
const windowNoticeCountSchema = nonNegativeCountSchema.nullable();

/** 창 안에 이 지역 공고에 넣은 수다. 시도 하나를 한 자리로 세는 시도는 그 지역만 연 공고의 수다. 고른 지역이면 null이다. */
const areaNoticeCountSchema = nonNegativeCountSchema.nullable();

/** 이용 중인 고객의 사업장 한 곳이다. 상호는 업체가 하나로 이어졌을 때만 있다. 없으면 화면이 사업자번호를 보인다. */
export const operatorAreaCustomerBusinessSchema = z.strictObject({
  customer: z.strictObject({ workspaceId: positiveBigintTextSchema, name: operatorCustomerNameSchema }),
  registeredBusinessId: positiveBigintTextSchema,
  businessNumber: businessNumberTextSchema,
  label: z.string().min(1).nullable(),
  source: operatorSeatAreaSourceSchema,
  noticeCount: windowNoticeCountSchema,
}).meta({ id: "OperatorAreaCustomerBusiness" });

/** 지역 하나에 든 사업장이다. 가장 많이 넣은 지역이 같은 수로 여럿이거나 고른 지역이 여럿이면 같은 사업장이 그 지역마다 나온다. */
export const operatorAreaPlacedBusinessSchema = operatorAreaCustomerBusinessSchema.safeExtend({
  areaNoticeCount: areaNoticeCountSchema,
}).meta({ id: "OperatorAreaPlacedBusiness" });

/**
 * 지역 한 줄이다. `customerBusinessCount`는 서로 다른 사업자번호의 수라, 두 고객이 같은 번호를 등록했으면 `businesses`의 줄 수보다 적다.
 * 남은 자리는 `capacity - customerBusinessCount`이고 음수면 넘친 것이다.
 */
export const operatorAreaCustomerAreaSchema = z.strictObject({
  eligibilityArea: eligibilityAreaSchema,
  capacity: areaCapacitySchema,
  customerBusinessCount: nonNegativeCountSchema,
  // 고객 번호 순, 같은 고객이면 등록 순이다.
  businesses: z.array(operatorAreaPlacedBusinessSchema),
}).meta({ id: "OperatorAreaCustomerArea" });

/** 이용 중인 고객의 사업장을 지역마다 모은 응답이다. 고객 사업장이 있거나 운영자가 받을 수를 정한 지역만 코드 순으로 싣는다. */
export const operatorAreaCustomersSchema = z.strictObject({
  areas: z.array(operatorAreaCustomerAreaSchema).max(maxEligibilityAreaSelection),
  /**
   * 출처가 `unknown`이라 어느 지역에도 세지 못한 사업장이다. `noticeCount`가 0보다 크면 자리를 말해 주는 공고가 없었던 것이다 — 위에 적은 공고에만
   * 넣었거나, 넣은 공고의 참가제한지역이 관측되지 않았거나, 지역 build가 없다.
   */
  unknownAreaBusinesses: z.array(operatorAreaCustomerBusinessSchema),
  meta: operatorAreaCustomerMetaSchema,
}).meta({ id: "OperatorAreaCustomers" });

/**
 * 고객 한 명의 사업장 한 곳이 드는 지역이다. 지역마다 지금 받을 수와 고객 사업장 수를 함께 싣는다. `customerBusinessCount`는 이용 중인 고객의 서로 다른
 * 사업자번호를 센 수다. `countsThisBusiness`가 참이면 이 번호가 그 수에 이미 들어 있어, 이 고객을 켜도 수가 늘지 않는다. 아직 켜지 않은 고객의 번호를
 * 이용 중인 다른 고객이 등록했을 때도 참이다.
 */
export const operatorCustomerBusinessAreaCountSchema = z.strictObject({
  registeredBusinessId: positiveBigintTextSchema,
  source: operatorSeatAreaSourceSchema,
  noticeCount: windowNoticeCountSchema,
  /**
   * `most-bid`면 가장 많이 넣은 지역 하나이고, 같은 수로 가장 많은 지역이 여럿이면 모두다. `operator`면 고른 지역이고, 시도 하나를 한 자리로 세는
   * 시도의 시군구를 골랐으면 그 시도다. `unknown`이면 비어 있다.
   */
  areas: z.array(z.strictObject({
    eligibilityArea: eligibilityAreaSchema,
    noticeCount: areaNoticeCountSchema,
    capacity: areaCapacitySchema,
    customerBusinessCount: nonNegativeCountSchema,
    countsThisBusiness: z.boolean(),
  })).max(maxEligibilityAreaSelection),
}).meta({ id: "OperatorCustomerBusinessAreaCount" });

export const operatorCustomerAreaCountsSchema = z.strictObject({
  // 등록 순이다.
  businesses: z.array(operatorCustomerBusinessAreaCountSchema).max(maxRegisteredBusinesses),
  meta: operatorAreaCustomerMetaSchema,
}).meta({ id: "OperatorCustomerAreaCounts" });

export type OperatorAreaCustomerMeta = z.infer<typeof operatorAreaCustomerMetaSchema>;
export type OperatorAreaCustomerBusiness = z.infer<typeof operatorAreaCustomerBusinessSchema>;
export type OperatorAreaCustomers = z.infer<typeof operatorAreaCustomersSchema>;
export type OperatorCustomerAreaCounts = z.infer<typeof operatorCustomerAreaCountsSchema>;
