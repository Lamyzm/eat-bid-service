/** @module 책임: v1 운영자 업체 목록 읽기와 목록 기준 적기 operation의 semantic route와 상태별 schema를 소유한다(ADR 0157). */
import { z } from "zod";

import { kstDateTextSchema } from "../../../atoms/calendar";
import { instantTextSchema } from "../../../atoms/instant";
import { problemDetailsSchema, unauthenticatedProblemResponse } from "../../../common/problem-details";
import { eligibilityAreaSchema } from "../../../values/eligibility-area";
import { martBuildLineageSchema } from "../../../values/mart-lineage";
import { createOperationRegistry, defineOperation } from "../../operation";
import {
  floorMultiplierTextSchema,
  maxOperatorFirmListAreas,
  maxOperatorListedFirms,
  operatorFirmListRuleCommandSchema,
  operatorFirmListRuleSchema,
  operatorListedFirmSchema,
  operatorRecommendableBidsQuerySchema,
} from "./firm-list.resource";

/**
 * 거르기와 세우기는 화면이 하므로 전국 업체를 한 응답에 싣는다. 모두 같은 build에서 센 수다.
 *
 * `period`가 null이면 아직 센 build가 없다는 뜻이고 업체가 없다는 뜻이 아니다. `rule`이 null이면 기준을 적지 않은 것이다.
 */
const operatorFirmListV1ResponseSchema = z.strictObject({
  period: z.strictObject({ fromKst: kstDateTextSchema, throughKst: kstDateTextSchema }).nullable(),
  lineage: martBuildLineageSchema,
  rule: operatorFirmListRuleSchema.nullable(),
  // 이 build가 높은 투찰을 셀 때 쓴 배수다. `rule`의 배수와 다르면 바꾼 값이 아직 반영되지 않은 것이다.
  countedHighBidFloorMultiplier: floorMultiplierTextSchema.nullable(),
  // 업체 줄과 기준이 가리키는 자리 지역의 이름이다. 지역 코드 순이다.
  areas: z.array(eligibilityAreaSchema).max(maxOperatorFirmListAreas),
  // 투찰이 많은 순이다.
  firms: z.array(operatorListedFirmSchema).max(maxOperatorListedFirms),
  asOf: instantTextSchema,
}).meta({ id: "OperatorFirmListV1Response" });

const operatorFirmListRuleV1ResponseSchema = operatorFirmListRuleSchema.meta({ id: "OperatorFirmListRuleV1Response" });

/** 운영자 권한(`app.operator_grant`)이 있어야 한다. 다른 업체의 성적이 실리므로 고객 화면에 열지 않는다. */
const operatorProblems = {
  ...unauthenticatedProblemResponse,
  403: { description: "신뢰하지 않는 Origin 또는 운영자 권한 없음", schema: problemDetailsSchema },
  500: { description: "예상하지 못한 서버 결함", schema: problemDetailsSchema },
  503: { description: "데이터베이스 또는 인증 의존성을 사용할 수 없음", schema: problemDetailsSchema },
} as const;

const versioning = { kind: "uri", prefix: "api", version: "1" } as const;
const tags = ["운영자 업체 목록"];

export const operatorFirmListV1Operations = {
  getOperatorFirmList: defineOperation({
    method: "get",
    versioning,
    route: { resource: "operator", segments: ["firm-list"] },
    operationId: "getOperatorFirmList",
    implementationOwner: "server",
    summary: "지난달까지 12달 동안 넣은 적이 있는 전국 업체를 업체마다 한 줄로, 목록을 나누는 기준과 함께 조회한다.",
    tags,
    pathSchema: z.undefined(),
    querySchema: operatorRecommendableBidsQuerySchema.default({}),
    bodySchema: z.undefined(),
    successResponses: {
      200: { description: "업체 목록 조회 성공", schema: operatorFirmListV1ResponseSchema },
    },
    problemResponses: { ...operatorProblems, 400: { description: "조건 형식 오류", schema: problemDetailsSchema } },
  }),
  setOperatorFirmListRule: defineOperation({
    method: "put",
    versioning,
    route: { resource: "operator", segments: ["firm-list", "rule"] },
    operationId: "setOperatorFirmListRule",
    implementationOwner: "server",
    summary: "업체 목록을 나누는 기준을 바꾸고 바꾼 기준을 돌려준다. 앞 기준은 지우지 않고 남긴다.",
    tags,
    pathSchema: z.undefined(),
    querySchema: z.undefined(),
    bodySchema: operatorFirmListRuleCommandSchema,
    successResponses: {
      200: { description: "바꾼 기준", schema: operatorFirmListRuleV1ResponseSchema },
    },
    problemResponses: {
      ...operatorProblems,
      400: { description: "요청 형식 오류 또는 자리로 고를 수 없는 지역", schema: problemDetailsSchema },
    },
  }),
} as const;

export const operatorFirmListV1OperationRegistry = createOperationRegistry([
  operatorFirmListV1Operations.getOperatorFirmList,
  operatorFirmListV1Operations.setOperatorFirmListRule,
] as const);

export type OperatorFirmListV1Response = z.infer<typeof operatorFirmListV1ResponseSchema>;
export type OperatorFirmListRuleV1Response = z.infer<typeof operatorFirmListRuleV1ResponseSchema>;
