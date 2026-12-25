/** @module 책임: v1 운영자 계정 사업장 칸 수 보기·바꾸기 operation의 semantic route와 상태별 schema를 소유한다(ADR 0146). */
import { z } from "zod";

import { positiveBigintTextSchema } from "../../../atoms/identifier";
import { problemDetailsSchema, unauthenticatedProblemResponse } from "../../../common/problem-details";
import { createOperationRegistry, defineOperation, pathParameter } from "../../operation";
import { operatorBusinessSlotsSchema, setOperatorBusinessSlotsCommandSchema } from "./business-slots.resource";

const operatorBusinessSlotsV1ResponseSchema = operatorBusinessSlotsSchema.meta({ id: "OperatorBusinessSlotsV1Response" });

const workspacePathSchema = z.strictObject({ workspaceId: positiveBigintTextSchema });

/** 운영자 권한(`app.operator_grant`)이 있어야 한다. 칸 수는 고객 화면에 열지 않는다(PDR-0044 결정 5). */
const operatorProblems = {
  ...unauthenticatedProblemResponse,
  403: { description: "신뢰하지 않는 Origin 또는 운영자 권한 없음", schema: problemDetailsSchema },
  404: { description: "계정이 없음", schema: problemDetailsSchema },
  500: { description: "예상하지 못한 서버 결함", schema: problemDetailsSchema },
  503: { description: "데이터베이스 또는 인증 의존성을 사용할 수 없음", schema: problemDetailsSchema },
} as const;

const versioning = { kind: "uri", prefix: "api", version: "1" } as const;
const tags = ["운영자 사업장 칸 수"];
const route = { resource: "operator", segments: ["customers", pathParameter("workspaceId"), "business-slots"] } as const;

export const operatorBusinessSlotsV1Operations = {
  getOperatorBusinessSlots: defineOperation({
    method: "get",
    versioning,
    route,
    operationId: "getOperatorBusinessSlots",
    implementationOwner: "server",
    summary: "계정 하나의 사업장 칸 수와 등록된 사업장 수, 칸 수를 바꾼 기록을 조회한다.",
    tags,
    pathSchema: workspacePathSchema,
    querySchema: z.undefined(),
    bodySchema: z.undefined(),
    successResponses: {
      200: { description: "칸 수 조회 성공", schema: operatorBusinessSlotsV1ResponseSchema },
    },
    problemResponses: operatorProblems,
  }),
  setOperatorBusinessSlots: defineOperation({
    method: "put",
    versioning,
    route,
    operationId: "setOperatorBusinessSlots",
    implementationOwner: "server",
    summary: "계정 하나의 사업장 칸 수를 바꾸고 바꾼 뒤의 칸 수를 돌려준다. 등록된 사업장 수보다 적어도 저장하고, 등록과 값은 바뀌지 않는다.",
    tags,
    pathSchema: workspacePathSchema,
    querySchema: z.undefined(),
    bodySchema: setOperatorBusinessSlotsCommandSchema,
    successResponses: {
      200: { description: "바꾼 뒤의 칸 수", schema: operatorBusinessSlotsV1ResponseSchema },
    },
    problemResponses: {
      ...operatorProblems,
      400: { description: "요청 형식 오류", schema: problemDetailsSchema },
    },
  }),
} as const;

export const operatorBusinessSlotsV1OperationRegistry = createOperationRegistry([
  operatorBusinessSlotsV1Operations.getOperatorBusinessSlots,
  operatorBusinessSlotsV1Operations.setOperatorBusinessSlots,
] as const);

export type OperatorBusinessSlotsV1Response = z.infer<typeof operatorBusinessSlotsV1ResponseSchema>;
