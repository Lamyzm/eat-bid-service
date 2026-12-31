/**
 * @module 책임: 홈 집계(`getMyHome`, v2) operation의 semantic route·query·상태별 schema를 소유한다(ADR 0129 결정 1, PDR-0038).
 */
import { z } from "zod";

import { problemDetailsSchema, unauthenticatedProblemResponse } from "../../../common/problem-details";
import { createOperationRegistry, defineOperation } from "../../operation";
import { bidBoardBusinessFilterSchema } from "../../v1/me/bid-board-conditions.query";
import { myHomeV2ResponseSchema } from "./home.response";

/**
 * 홈 집계에 덧붙일 칸이다(#1182). 보낸 요청에만 싣는다. 한 값도 배열로 편다.
 * - `region` 고른 사업장이 최근 1년에 넣은 공고가 가장 많은 공고지역 시도(`region`). 화면은 전국 현황판의 시군구 타일을 이 시도로 연다.
 * - `collected` 회차 요약 숫자가 담은 결과 수집의 범위(`basis.collected`, ADR 0140).
 * - `closing-today` 오늘 마감하는 공고에 내가 넣은 줄과 그 마감 시각(`closingToday`). 홈의 시각 줄이 마감 시각으로 묶는 데 쓴다(#1546).
 */
export const MY_HOME_INCLUDES = ["region", "collected", "closing-today"] as const;
export const myHomeIncludeSchema = z.preprocess(
  (value) => (value === undefined ? undefined : Array.isArray(value) ? value : [value]),
  z.array(z.enum(MY_HOME_INCLUDES)).min(1).max(MY_HOME_INCLUDES.length),
);

/**
 * 사업장 조건과 덧붙일 칸이다. `businessId`를 보내지 않으면 계정의 활성 등록 사업장 전부이고, 하나라도 요청 계정의 것이 아니면 403이다(결과 기간
 * 집계와 같다). `include`를 보내지 않으면 응답에 그 key가 없다.
 */
export const myHomeQuerySchema = z.strictObject({
  businessId: bidBoardBusinessFilterSchema.optional(),
  include: myHomeIncludeSchema.optional(),
}).meta({ id: "MyHomeQuery" });

/**
 * 홈이 화면마다 있는 operation(장부·넣을 공고·기간 집계)을 하나씩 부르면 앞 응답을 기다리는 폭포가 생기고 첫 접속 예산(본문 완료 3초)을
 * 요청 수가 잡아먹는다. 그래서 계정 사실은 이 하나로 받는다. 공개 사실(전국 현황판)은 싣지 않는다 — 계정 응답은 서버 재사용을 할 수 없어
 * 사람마다 다시 계산하게 된다(ADR 0113 결정 3).
 */
export const myHomeV2Operations = {
  getMyHome: defineOperation({
    method: "get",
    versioning: { kind: "uri", prefix: "api", version: "2" },
    route: { resource: "me", segments: ["home"] },
    operationId: "getMyHome",
    implementationOwner: "server",
    summary: "홈 한 화면의 계정 사실(개찰 날의 시간대와 줄·오늘 마감하는 내 공고·이번 달 내 개찰·놓쳤지만 eatbid면 낙찰·새로 나온 결과·"
      + "확장 연결·가장 많이 넣은 공고지역 시도)을 고른 사업장으로 한 번에 낸다. 숫자는 공고 단위다.",
    tags: ["내 계정과 조건"],
    pathSchema: z.undefined(),
    querySchema: myHomeQuerySchema.default({}),
    bodySchema: z.undefined(),
    successResponses: {
      200: { description: "홈 집계 조회 성공", schema: myHomeV2ResponseSchema },
    },
    problemResponses: {
      400: { description: "query가 유효하지 않음", schema: problemDetailsSchema },
      ...unauthenticatedProblemResponse,
      403: { description: "요청 계정의 사업장이 아닌 `businessId` 또는 계정 초기화 미완료", schema: problemDetailsSchema },
      500: { description: "예상하지 못한 서버 결함", schema: problemDetailsSchema },
      503: { description: "데이터베이스 또는 인증 의존성을 사용할 수 없음", schema: problemDetailsSchema },
    },
  }),
} as const;

export const myHomeV2OperationRegistry = createOperationRegistry([myHomeV2Operations.getMyHome] as const);

export type MyHomeQuery = z.output<typeof myHomeQuerySchema>;
