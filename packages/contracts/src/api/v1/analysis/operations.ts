/** @module 책임: v1 분석 조회의 semantic route·상태별 공개 schema 계약과 operation registry를 소유한다. */
import { z } from "zod";

import { problemDetailsSchema, unauthenticatedProblemResponse } from "../../../common/problem-details";
import { createOperationRegistry, defineOperation } from "../../operation";
import { analysisConditionOptionsV1ResponseSchema } from "./condition-options.response";
import { analysisTimeSeriesV1ResponseSchema } from "./find-analysis-time-series.response";
import { analysisHistoryV1ResponseSchema } from "./find-analysis-history.response";
import { analysisDistributionV1ResponseSchema } from "./find-analysis-distribution.response";
import { analysisMonthlyV1ResponseSchema } from "./find-analysis-monthly.response";
import {
  analysisConditionOptionsQuerySchema,
  analysisDistributionQuerySchema,
  analysisHistoryQuerySchema,
  analysisMonthlyQuerySchema,
  analysisTimeSeriesQuerySchema,
} from "./condition-query";

export const analysisV1Operations = {
  findTimeSeries: defineOperation({
    method: "get",
    versioning: { kind: "uri", prefix: "api", version: "1" },
    route: { resource: "analysis", segments: ["time-series"] },
    operationId: "findAnalysisTimeSeries",
    implementationOwner: "server",
    summary: "한 기관의 실제 낙찰점과 같은 조건의 지역·전국 관측을 시간축에서 함께 조회한다."
      + " 기관 점과 비교군을 한 응답으로 내며, 넓은 범위의 비교군은 실제 점이 아니라 관측 밀도로 온다."
      + " 기간은 양끝 포함 KST 달력일이고 명단 범위도 양끝 포함이다. 지역 비교는 코드 체계와 코드값을 함께 지정한다.",
    tags: ["공고와 분석"],
    pathSchema: z.strictObject({}),
    querySchema: analysisTimeSeriesQuerySchema,
    bodySchema: z.undefined(),
    successResponses: {
      200: { description: "분석 시간축 조회 성공. 자료가 준비되지 않은 상태도 200이며 meta가 사유를 말한다", schema: analysisTimeSeriesV1ResponseSchema },
    },
    problemResponses: {
      400: {
        description: "query가 유효하지 않거나 비교 모집단과 지역 축의 짝, 기간 상한·순서, 명단 범위 순서를 어김",
        schema: problemDetailsSchema,
      },
      ...unauthenticatedProblemResponse,
      403: { description: "이 분석을 볼 수 있는 인가가 없음", schema: problemDetailsSchema },
      404: { description: "요청한 기관·지역 코드값·낙찰 방식 코드값을 찾을 수 없음", schema: problemDetailsSchema },
      500: { description: "예상하지 못한 서버 결함", schema: problemDetailsSchema },
      503: { description: "데이터베이스를 사용할 수 없음", schema: problemDetailsSchema },
    },
  }),
  findConditionOptions: defineOperation({
    method: "get",
    versioning: { kind: "uri", prefix: "api", version: "1" },
    route: { resource: "analysis", segments: ["condition-options"] },
    operationId: "findAnalysisConditionOptions",
    implementationOwner: "server",
    summary: "지금 조건에서 고를 수 있는 비교 지역·기관·품목과 그 건수를 조회한다."
      + " 지역과 품목의 건수는 그 축 하나만 푼 집합에서 세므로 \"이것으로 바꾸면 몇 건이 되나\"를 말한다."
      + " 기관은 고른 비교 지역 안에서만 세고 검색어로 좁힌다.",
    tags: ["공고와 분석"],
    pathSchema: z.strictObject({}),
    querySchema: analysisConditionOptionsQuerySchema,
    bodySchema: z.undefined(),
    successResponses: {
      200: { description: "조건 사전 조회 성공", schema: analysisConditionOptionsV1ResponseSchema },
    },
    problemResponses: {
      400: {
        description: "query가 유효하지 않거나 비교 모집단과 지역 축의 짝, 기간 상한·순서, 명단 범위 순서를 어김",
        schema: problemDetailsSchema,
      },
      ...unauthenticatedProblemResponse,
      403: { description: "이 분석을 볼 수 있는 인가가 없음", schema: problemDetailsSchema },
      404: { description: "요청한 기관·지역 코드값을 찾을 수 없음", schema: problemDetailsSchema },
      500: { description: "예상하지 못한 서버 결함", schema: problemDetailsSchema },
      503: { description: "데이터베이스를 사용할 수 없음", schema: problemDetailsSchema },
    },
  }),
  findHistory: defineOperation({
    method: "get",
    versioning: { kind: "uri", prefix: "api", version: "1" },
    route: { resource: "analysis", segments: ["history"] },
    operationId: "findAnalysisHistory",
    implementationOwner: "server",
    summary: "시간축과 같은 조건의 전체 개찰 이력을 이 기관 또는 지역·전국 전체 중 한 집단에서 페이지로 조회한다."
      + " 정렬은 조건의 날짜 기준 최신순이고 같은 날은 회차 id 역순이다."
      + " 다음 페이지는 첫 응답의 buildId를 되돌려 보내 같은 build를 이어 읽는다.",
    tags: ["공고와 분석"],
    pathSchema: z.strictObject({}),
    querySchema: analysisHistoryQuerySchema,
    bodySchema: z.undefined(),
    successResponses: {
      200: { description: "이력 페이지 조회 성공. 자료가 없으면 빈 목록이며 meta가 기준 build를 말한다", schema: analysisHistoryV1ResponseSchema },
    },
    problemResponses: {
      400: {
        description: "query가 유효하지 않거나 조건 규칙을 어김, 또는 cursor가 이 조건·build의 줄이 아님",
        schema: problemDetailsSchema,
      },
      ...unauthenticatedProblemResponse,
      403: { description: "이 분석을 볼 수 있는 인가가 없음", schema: problemDetailsSchema },
      404: { description: "요청한 기관·지역 코드값을 찾을 수 없음", schema: problemDetailsSchema },
      409: { description: "고정을 요청한 mart build가 더 이상 활성이 아님. 첫 페이지부터 다시 읽는다", schema: problemDetailsSchema },
      500: { description: "예상하지 못한 서버 결함", schema: problemDetailsSchema },
      503: { description: "데이터베이스를 사용할 수 없음", schema: problemDetailsSchema },
    },
  }),
  findDistribution: defineOperation({
    method: "get",
    versioning: { kind: "uri", prefix: "api", version: "1" },
    route: { resource: "analysis", segments: ["distribution"] },
    operationId: "findAnalysisDistribution",
    implementationOwner: "server",
    summary: "시간축과 같은 조건에서 기관과 비교군의 낙찰 값이 어느 구간에 모였는지 같은 구간 경계로 센다."
      + " 값 축은 낙찰 사정률(기본)이나 기초금액 대비 낙찰률(rateBasis=base)이다."
      + " 사정률 구간은 하한율에서 시작하는 0.1%p 폭 열 칸이고, 기초금액 대비 구간은 하한율 1.6%p 아래에서 시작하는 0.1%p 폭 예순네 칸이며"
      + " 그 아래·위의 건수를 따로 준다. 각 집단의 전체 수가 함께 오므로 비중은 화면이 계산한다."
      + " include=summary면 집단마다 가운데 값과 below보다 낮은 회차 수를 함께 낸다.",
    tags: ["공고와 분석"],
    pathSchema: z.strictObject({}),
    querySchema: analysisDistributionQuerySchema,
    bodySchema: z.undefined(),
    successResponses: {
      200: { description: "분포 조회 성공. 자료가 없으면 빈 구간이며 meta가 기준 build를 말한다", schema: analysisDistributionV1ResponseSchema },
    },
    problemResponses: {
      400: {
        description: "query가 유효하지 않거나 비교 모집단과 지역 축의 짝, 기간 상한·순서, 명단 범위 순서를 어기거나"
          + " below가 요약 없이 오거나 값 축과 자릿수가 다름",
        schema: problemDetailsSchema,
      },
      ...unauthenticatedProblemResponse,
      403: { description: "이 분석을 볼 수 있는 인가가 없음", schema: problemDetailsSchema },
      404: { description: "요청한 기관·지역 코드값을 찾을 수 없음", schema: problemDetailsSchema },
      500: { description: "예상하지 못한 서버 결함", schema: problemDetailsSchema },
      503: { description: "데이터베이스를 사용할 수 없음", schema: problemDetailsSchema },
    },
  }),
  findMonthly: defineOperation({
    method: "get",
    versioning: { kind: "uri", prefix: "api", version: "1" },
    route: { resource: "analysis", segments: ["monthly"] },
    operationId: "findAnalysisMonthly",
    implementationOwner: "server",
    summary: "분포와 같은 조건에서 기관과 비교군의 낙찰 값을 조건의 날짜 기준 KST 달마다 건수·평균·10·25·50·75·90 분위로 요약한다."
      + " 회차가 없는 달도 줄로 오고, 기간이 달 중간에서 시작하거나 끝나면 그 달의 시작·끝 날짜를 함께 준다."
      + " 값 축은 낙찰 사정률(기본)이나 기초금액 대비 낙찰률(rateBasis=base)이다.",
    tags: ["공고와 분석"],
    pathSchema: z.strictObject({}),
    querySchema: analysisMonthlyQuerySchema,
    bodySchema: z.undefined(),
    successResponses: {
      200: { description: "달마다 값 조회 성공. 자료가 없으면 빈 달 목록이며 meta가 기준 build를 말한다", schema: analysisMonthlyV1ResponseSchema },
    },
    problemResponses: {
      400: {
        description: "query가 유효하지 않거나 비교 모집단과 지역 축의 짝, 기간 상한·순서, 명단 범위 순서를 어김",
        schema: problemDetailsSchema,
      },
      ...unauthenticatedProblemResponse,
      403: { description: "이 분석을 볼 수 있는 인가가 없음", schema: problemDetailsSchema },
      404: { description: "요청한 기관·지역 코드값을 찾을 수 없음", schema: problemDetailsSchema },
      500: { description: "예상하지 못한 서버 결함", schema: problemDetailsSchema },
      503: { description: "데이터베이스를 사용할 수 없음", schema: problemDetailsSchema },
    },
  }),
} as const;

export const analysisV1OperationRegistry = createOperationRegistry([
  analysisV1Operations.findTimeSeries,
  analysisV1Operations.findConditionOptions,
  analysisV1Operations.findHistory,
  analysisV1Operations.findDistribution,
  analysisV1Operations.findMonthly,
] as const);

