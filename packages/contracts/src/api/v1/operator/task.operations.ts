/**
 * @module 책임: v1 운영 할 일 operation의 semantic route와 상태별 schema를 소유한다(ADR 0094 결정 1, admin-ia spec §2, #701).
 */
import { z } from "zod";

import { problemDetailsSchema, unauthenticatedProblemResponse } from "../../../common/problem-details";
import { createOperationRegistry, defineOperation } from "../../operation";
import { operatorTaskListQuerySchema, operatorTaskListSchema } from "./task.resource";

/** 운영자 권한(`app.operator_grant`)이 있어야 한다. 권한의 권위는 서버 `OperatorGuard`다(ADR 0089 결정 9). */
const operatorProblems = {
  ...unauthenticatedProblemResponse,
  403: { description: "운영자 권한 없음", schema: problemDetailsSchema },
  500: { description: "예상하지 못한 서버 결함", schema: problemDetailsSchema },
  503: { description: "데이터베이스 또는 인증 의존성을 사용할 수 없음", schema: problemDetailsSchema },
} as const;

export const operatorTaskV1Operations = {
  listOperatorTasks: defineOperation({
    method: "get",
    versioning: { kind: "uri", prefix: "api", version: "1" },
    route: { resource: "operator", segments: ["tasks"] },
    operationId: "listOperatorTasks",
    implementationOwner: "server",
    summary: "저장된 사실에서 운영 할 일 다섯 종류(새 고객·만료 7일 전·만료됨·지역 정할 사업장·다시 연락)를 만들어 종류별 수와 줄로 조회한다.",
    tags: ["운영 할 일"],
    pathSchema: z.undefined(),
    querySchema: operatorTaskListQuerySchema,
    bodySchema: z.undefined(),
    successResponses: { 200: { description: "종류별 할 일", schema: operatorTaskListSchema } },
    problemResponses: { ...operatorProblems, 400: { description: "종류나 쪽 형식 오류", schema: problemDetailsSchema } },
  }),
} as const;

export const operatorTaskV1OperationRegistry = createOperationRegistry([
  operatorTaskV1Operations.listOperatorTasks,
] as const);

export type OperatorTaskListV1Response = z.infer<typeof operatorTaskListSchema>;
