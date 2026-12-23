/** @module 책임: v1 내 개찰 하루 조회(`getMyOpeningDay`)의 semantic route와 상태별 공개 schema 계약을 소유한다(ADR 0134 결정 3). */
import { z } from "zod";

import { problemDetailsSchema, unauthenticatedProblemResponse } from "../../../common/problem-details";
import { createOperationRegistry, defineOperation, pathParameter } from "../../operation";
import { openingDayPathSchema } from "../opening-days/operations";
import { myOpeningDayV1ResponseSchema } from "./opening-days.response";

/** 공유 사실(`getOpeningDay`)과 나눈 까닭은 계정마다 값이 달라서다(ADR 0129 결정 3). 화면은 하루를 열 때 둘을 함께 부른다. */
export const myOpeningDayV1Operations = {
  getMyOpeningDay: defineOperation({
    method: "get",
    versioning: { kind: "uri", prefix: "api", version: "1" },
    route: { resource: "me", segments: ["opening-days", pathParameter("day")] },
    operationId: "getMyOpeningDay",
    implementationOwner: "server",
    summary: "하루(KST) 개찰 공고 가운데 내 사업장이 넣은 공고마다 넣은 값·결과·지금 방식으로 다시 계산한 eatbid 값을 조회한다. 명단 공개 전 공고는 없다.",
    tags: ["내 계정과 조건"],
    pathSchema: openingDayPathSchema,
    querySchema: z.undefined(),
    bodySchema: z.undefined(),
    successResponses: { 200: { description: "내 개찰 하루 조회 성공", schema: myOpeningDayV1ResponseSchema } },
    problemResponses: {
      400: { description: "날짜가 유효하지 않음", schema: problemDetailsSchema },
      ...unauthenticatedProblemResponse,
      403: { description: "계정 초기화가 끝나지 않음", schema: problemDetailsSchema },
      500: { description: "예상하지 못한 서버 결함", schema: problemDetailsSchema },
      503: { description: "데이터베이스 또는 인증 의존성을 사용할 수 없음", schema: problemDetailsSchema },
    },
  }),
} as const;

export const myOpeningDayV1OperationRegistry = createOperationRegistry([myOpeningDayV1Operations.getMyOpeningDay] as const);
