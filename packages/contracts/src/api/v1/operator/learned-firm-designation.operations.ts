/** @module 책임: v1 운영자 학습 업체 정하기 operation의 semantic route와 상태별 schema를 소유한다(ADR 0089 결정 4). */
import { z } from "zod";

import { problemDetailsSchema, unauthenticatedProblemResponse } from "../../../common/problem-details";
import { createOperationRegistry, defineOperation } from "../../operation";
import { designateLearnedFirmCommandSchema, learnedFirmDesignationResultSchema } from "./learned-firm-designation.resource";

/** 운영자 권한(`app.operator_grant`)이 있어야 한다. 없으면 403이다. */
export const operatorLearnedFirmDesignationV1Operations = {
  designateLearnedFirm: defineOperation({
    method: "post",
    versioning: { kind: "uri", prefix: "api", version: "1" },
    route: { resource: "operator", segments: ["learned-firm-designations"] },
    operationId: "designateLearnedFirm",
    implementationOwner: "server",
    summary: "계정의 학습 업체를 정한다. 그 계정이 값을 받는 사업장의 업체여야 하고, 다음 값 계산 회차부터 학습 값이다.",
    tags: ["운영자 학습 업체"],
    pathSchema: z.undefined(),
    querySchema: z.undefined(),
    bodySchema: designateLearnedFirmCommandSchema,
    successResponses: {
      200: { description: "정했거나 정하지 못한 이유", schema: learnedFirmDesignationResultSchema },
    },
    problemResponses: {
      ...unauthenticatedProblemResponse,
      400: { description: "요청 형식 오류", schema: problemDetailsSchema },
      403: { description: "신뢰하지 않는 Origin 또는 운영자 권한 없음", schema: problemDetailsSchema },
      404: { description: "대상 계정이 없음", schema: problemDetailsSchema },
      500: { description: "예상하지 못한 서버 결함", schema: problemDetailsSchema },
      503: { description: "데이터베이스 또는 인증 의존성을 사용할 수 없음", schema: problemDetailsSchema },
    },
  }),
} as const;

export const operatorLearnedFirmDesignationV1OperationRegistry = createOperationRegistry([
  operatorLearnedFirmDesignationV1Operations.designateLearnedFirm,
] as const);
