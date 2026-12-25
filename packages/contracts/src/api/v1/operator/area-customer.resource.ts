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
import { bidBoardBusinessAreaSourceSchema } from "../me/bid-board.response";
import { maxRegisteredBusinesses } from "../me/business.resource";
import { areaCapacitySchema } from "./area-capacity.resource";
import { operatorCustomerNameSchema } from "./customer.resource";

/**
 * 지난 투찰을 센 창과 근거다(AGENTS 7). 창은 이번 KST 달을 포함한 12달이고 끝은 `asOf`다. 넣은 공고는 업체 회차 mart, 지역은 참가제한지역 회차
 * mart의 활성 build에서 읽으므로 그 build 뒤에 개찰한 공고는 다음 build에 든다. 두 build 가운데 하나라도 `buildId`가 null이면 지난 투찰을 읽지 못한
 * 응답이고, 그때 `past-bids`가 아닌 출처를 "투찰 기록이 없다"고 읽으면 안 된다.
 */
export const operatorAreaCustomerMetaSchema = z.strictObject({
  asOf: instantTextSchema,
  window: z.strictObject({ fromMonth: kstMonthTextSchema, throughMonth: kstMonthTextSchema }),
  calculationVersion: z.string().min(1).max(32),
  firmRoundBuild: martBuildLineageSchema,
  eligibilityRoundBuild: martBuildLineageSchema,
}).meta({ id: "OperatorAreaCustomerMeta" });

/** 이용 중인 고객의 사업장 한 곳이다. 상호는 업체가 하나로 이어졌을 때만 있다. 없으면 화면이 사업자번호를 보인다. */
export const operatorAreaCustomerBusinessSchema = z.strictObject({
  customer: z.strictObject({ workspaceId: positiveBigintTextSchema, name: operatorCustomerNameSchema }),
  registeredBusinessId: positiveBigintTextSchema,
  businessNumber: businessNumberTextSchema,
  label: z.string().min(1).nullable(),
  source: bidBoardBusinessAreaSourceSchema,
}).meta({ id: "OperatorAreaCustomerBusiness" });

/**
 * 지역 한 줄이다. `customerBusinessCount`는 서로 다른 사업자번호의 수라, 두 고객이 같은 번호를 등록했으면 `businesses`의 줄 수보다 적다.
 * 남은 자리는 `capacity - customerBusinessCount`이고 음수면 넘친 것이다.
 */
export const operatorAreaCustomerAreaSchema = z.strictObject({
  eligibilityArea: eligibilityAreaSchema,
  capacity: areaCapacitySchema,
  customerBusinessCount: nonNegativeCountSchema,
  // 고객 번호 순, 같은 고객이면 등록 순이다.
  businesses: z.array(operatorAreaCustomerBusinessSchema),
}).meta({ id: "OperatorAreaCustomerArea" });

/** 이용 중인 고객의 사업장을 지역마다 모은 응답이다. 고객 사업장이 있거나 운영자가 받을 수를 정한 지역만 코드 순으로 싣는다. */
export const operatorAreaCustomersSchema = z.strictObject({
  areas: z.array(operatorAreaCustomerAreaSchema).max(maxEligibilityAreaSelection),
  /** 지난 투찰도 고른 지역도 없어 어느 지역에도 세지 못한 사업장이다. */
  unknownAreaBusinesses: z.array(operatorAreaCustomerBusinessSchema),
  meta: operatorAreaCustomerMetaSchema,
}).meta({ id: "OperatorAreaCustomers" });

/**
 * 고객 한 명의 사업장 한 곳이 드는 지역이다. 지역마다 지금 받을 수와 고객 사업장 수를 함께 싣는다. `customerBusinessCount`는 이용 중인 고객만 세므로
 * 아직 켜지 않은 고객의 사업장은 그 수에 없다.
 */
export const operatorCustomerBusinessAreaCountSchema = z.strictObject({
  registeredBusinessId: positiveBigintTextSchema,
  source: bidBoardBusinessAreaSourceSchema,
  /** 창 안에 넣은 공고 수다. 시도 전체 제한 공고도 든다. */
  noticeCount: nonNegativeCountSchema,
  /**
   * `past-bids`면 가장 많이 넣은 지역 하나이고, 같은 수로 가장 많은 지역이 여럿이면 모두다. `operator`면 고른 지역이다. `unset`이면 비어 있다.
   */
  areas: z.array(z.strictObject({
    eligibilityArea: eligibilityAreaSchema,
    /** 창 안에 이 지역 공고에 넣은 수다. 고른 지역이면 null이다. */
    noticeCount: nonNegativeCountSchema.nullable(),
    capacity: areaCapacitySchema,
    customerBusinessCount: nonNegativeCountSchema,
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
