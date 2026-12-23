/** @module 책임: v1 전국 개찰 예정 수 읽기(`getIntakeOpenings`)의 semantic route와 상태별 공개 schema 계약을 소유한다(#1243). */
import { z } from "zod";

import { problemDetailsSchema, unauthenticatedProblemResponse } from "../../../common/problem-details";
import { createOperationRegistry, defineOperation } from "../../operation";
import { intakeOpeningsV1ResponseSchema } from "./openings.response";

/**
 * 입력이 없다. 계정과 무관한 공개 사실이라 사업장이 없거나 이용권이 없는 계정도 읽고, 오늘 수집과 같이 로그인 뒤에만 연다. 오늘 수집의
 * 결과 갈래(`listTodayIntake kind=results`)는 오늘 **나온** 결과를 세고 이 operation은 오늘 **개찰할** 공고를 센다 — 둘은 다른 수다.
 */
export const intakeOpeningsV1Operations = {
  getIntakeOpenings: defineOperation({
    method: "get",
    versioning: { kind: "uri", prefix: "api", version: "1" },
    route: { resource: "intake", segments: ["openings"] },
    operationId: "getIntakeOpenings",
    implementationOwner: "server",
    summary: "오늘(KST) 개찰할 공고 수를 공고지역 시도별로 센다. 오늘 개찰이 없으면 14일 안의 다음 개찰일이다.",
    tags: ["수집 표지"],
    pathSchema: z.undefined(),
    querySchema: z.undefined(),
    bodySchema: z.undefined(),
    successResponses: { 200: { description: "개찰 예정 수 조회 성공", schema: intakeOpeningsV1ResponseSchema } },
    problemResponses: {
      ...unauthenticatedProblemResponse,
      500: { description: "예상하지 못한 서버 결함", schema: problemDetailsSchema },
      503: { description: "데이터베이스를 사용할 수 없음", schema: problemDetailsSchema },
    },
  }),
} as const;

export const intakeOpeningsV1OperationRegistry = createOperationRegistry([intakeOpeningsV1Operations.getIntakeOpenings] as const);
