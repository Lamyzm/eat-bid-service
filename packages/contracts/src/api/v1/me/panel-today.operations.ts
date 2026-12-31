/** @module 책임: 확장 사이드 패널의 `오늘 넣을 공고`를 읽는 operation의 semantic route·상태별 schema를 소유한다(#1556). */
import { z } from "zod";

import { problemDetailsSchema, unauthenticatedProblemResponse } from "../../../common/problem-details";
import { createOperationRegistry, defineOperation } from "../../operation";
import { myPanelTodayV1ResponseSchema } from "./panel-today.response";

/**
 * 공고 기록(`getMyPanelNotice`)에 붙이지 않고 따로 둔다. 그 조회는 사업장과 공고번호가 있어야 하는데, 이 목록은 공고를 열지 않았거나 eaT에 로그인하지
 * 않은 화면에도 보인다. 계정의 사업장 전부를 기준으로 한다.
 */
export const myPanelTodayV1Operations = {
  listMyPanelTodayNotices: defineOperation({
    method: "get",
    versioning: { kind: "uri", prefix: "api", version: "1" },
    route: { resource: "me", segments: ["panel-today"] },
    operationId: "listMyPanelTodayNotices",
    implementationOwner: "server",
    summary: "계정이 최근 1년 동안 넣은 지역과 품목의 공고 가운데 오늘 마감할 공고를 마감이 빠른 순으로 낸다. 넣은 것을 확인한 사업장을 함께 싣고 값은 싣지 않는다.",
    tags: ["내 계정과 조건"],
    pathSchema: z.undefined(),
    querySchema: z.undefined(),
    bodySchema: z.undefined(),
    successResponses: {
      200: { description: "오늘 넣을 공고 조회 성공", schema: myPanelTodayV1ResponseSchema },
    },
    problemResponses: {
      ...unauthenticatedProblemResponse,
      403: { description: "계정 초기화 미완료", schema: problemDetailsSchema },
      500: { description: "예상하지 못한 서버 결함", schema: problemDetailsSchema },
      503: { description: "데이터베이스 또는 인증 의존성을 사용할 수 없음", schema: problemDetailsSchema },
    },
  }),
} as const;

export const myPanelTodayV1OperationRegistry = createOperationRegistry([myPanelTodayV1Operations.listMyPanelTodayNotices] as const);
