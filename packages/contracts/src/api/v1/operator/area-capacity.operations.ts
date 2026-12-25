/** @module 책임: v1 운영자 지역별 받을 사업장 수 보기·바꾸기 operation의 semantic route와 상태별 schema를 소유한다(ADR 0146). */
import { z } from "zod";

import { positiveBigintTextSchema } from "../../../atoms/identifier";
import { problemDetailsSchema, unauthenticatedProblemResponse } from "../../../common/problem-details";
import { createOperationRegistry, defineOperation, pathParameter } from "../../operation";
import { operatorAreaCapacitiesSchema, setOperatorAreaCapacityCommandSchema } from "./area-capacity.resource";

const operatorAreaCapacitiesV1ResponseSchema = operatorAreaCapacitiesSchema.meta({ id: "OperatorAreaCapacitiesV1Response" });

/** 운영자 권한(`app.operator_grant`)이 있어야 한다. 받을 수와 다른 고객의 수는 고객 화면에 열지 않는다(PDR-0044 결정 5). */
const operatorProblems = {
  ...unauthenticatedProblemResponse,
  403: { description: "신뢰하지 않는 Origin 또는 운영자 권한 없음", schema: problemDetailsSchema },
  500: { description: "예상하지 못한 서버 결함", schema: problemDetailsSchema },
  503: { description: "데이터베이스 또는 인증 의존성을 사용할 수 없음", schema: problemDetailsSchema },
} as const;

const versioning = { kind: "uri", prefix: "api", version: "1" } as const;
const tags = ["운영자 지역별 받을 사업장 수"];

export const operatorAreaCapacityV1Operations = {
  listOperatorAreaCapacities: defineOperation({
    method: "get",
    versioning,
    route: { resource: "operator", segments: ["area-capacities"] },
    operationId: "listOperatorAreaCapacities",
    implementationOwner: "server",
    summary: "운영자가 받을 고객 사업장 수를 정한 eaT 참가제한지역과 기본값, 바꾼 기록을 조회한다.",
    tags,
    pathSchema: z.undefined(),
    querySchema: z.undefined(),
    bodySchema: z.undefined(),
    successResponses: {
      200: { description: "지역별 받을 수 조회 성공", schema: operatorAreaCapacitiesV1ResponseSchema },
    },
    problemResponses: operatorProblems,
  }),
  setOperatorAreaCapacity: defineOperation({
    method: "put",
    versioning,
    route: { resource: "operator", segments: ["area-capacities", pathParameter("codeValueId")] },
    operationId: "setOperatorAreaCapacity",
    implementationOwner: "server",
    summary: "eaT 참가제한지역 하나의 받을 고객 사업장 수를 바꾸고 바꾼 뒤의 지역별 수를 돌려준다. 이용권 발급을 막는 데 쓰지 않는다.",
    tags,
    pathSchema: z.strictObject({ codeValueId: positiveBigintTextSchema }),
    querySchema: z.undefined(),
    bodySchema: setOperatorAreaCapacityCommandSchema,
    successResponses: {
      200: { description: "바꾼 뒤의 지역별 받을 수", schema: operatorAreaCapacitiesV1ResponseSchema },
    },
    problemResponses: {
      ...operatorProblems,
      400: { description: "요청 형식 오류", schema: problemDetailsSchema },
      404: { description: "고객 사업장을 세는 eaT 참가제한지역 코드가 아님", schema: problemDetailsSchema },
    },
  }),
} as const;

export const operatorAreaCapacityV1OperationRegistry = createOperationRegistry([
  operatorAreaCapacityV1Operations.listOperatorAreaCapacities,
  operatorAreaCapacityV1Operations.setOperatorAreaCapacity,
] as const);

export type OperatorAreaCapacitiesV1Response = z.infer<typeof operatorAreaCapacitiesV1ResponseSchema>;
