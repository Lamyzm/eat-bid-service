/** @module 책임: v1 운영자 수집 관제 보드·모드 상세 조회 operation의 semantic route와 상태별 schema를 소유한다(ADR 0092, #574). */
import { z } from "zod";

import { positiveBigintTextSchema } from "../../../atoms/identifier";
import { instantTextSchema } from "../../../atoms/instant";
import { problemDetailsSchema, unauthenticatedProblemResponse } from "../../../common/problem-details";
import { createOperationRegistry, defineOperation, pathParameter } from "../../operation";
import {
  collectionSourceSummarySchema,
  collectionTickSchema,
  maxCollectionModeViolations,
  maxCollectionTicks,
  maxOpenViolations,
  monitoringViolationSchema,
} from "./collection-monitor.resource";

/** 수집 소스·모드 수 상한이다. 2026-12-10 운영 다섯 줄이다. */
const maxCollectionSources = 100;

const collectionBoardV1ResponseSchema = z.strictObject({
  // 서버가 읽은 시각이다. 화면은 경과를 이 시각 기준으로 센다 — 브라우저 시계와 어긋나도 판정 근거와 같은 기준이 된다.
  observedAt: instantTextSchema,
  sources: z.array(collectionSourceSummarySchema).max(maxCollectionSources),
  // 원장 전체의 열린 위반이다. 모드에 붙지 않는 위반(`capture-freshness`, `cron-workflow:*` 등)도 여기 있다. 첫 관측이 이른 것부터.
  openViolations: z.array(monitoringViolationSchema).max(maxOpenViolations),
}).meta({ id: "CollectionBoardV1Response" });

const collectionSourceDetailV1ResponseSchema = z.strictObject({
  observedAt: instantTextSchema,
  summary: collectionSourceSummarySchema,
  // 시작이 늦은 회차부터.
  ticks: z.array(collectionTickSchema).max(maxCollectionTicks),
  // 이 모드에 붙은 위반 중 열린 것과 30일 안에 닫힌 것. 첫 관측이 늦은 것부터.
  violations: z.array(monitoringViolationSchema).max(maxCollectionModeViolations),
}).meta({ id: "CollectionSourceDetailV1Response" });

const collectionSourcePathSchema = z.strictObject({ collectionSourceId: positiveBigintTextSchema });

/** 운영자 권한(`app.operator_grant`)이 있어야 한다. 수집 원장은 고객 화면에 열지 않는다. */
const operatorProblems = {
  ...unauthenticatedProblemResponse,
  403: { description: "신뢰하지 않는 Origin 또는 운영자 권한 없음", schema: problemDetailsSchema },
  500: { description: "예상하지 못한 서버 결함", schema: problemDetailsSchema },
  503: { description: "데이터베이스 또는 인증 의존성을 사용할 수 없음", schema: problemDetailsSchema },
} as const;

export const operatorCollectionMonitorV1Operations = {
  getCollectionBoard: defineOperation({
    method: "get",
    versioning: { kind: "uri", prefix: "api", version: "1" },
    route: { resource: "operator", segments: ["collection-sources"] },
    operationId: "getCollectionBoard",
    implementationOwner: "server",
    summary: "수집 소스·모드마다 기준 값, 마지막 회차, 마지막 생산적 회차, 직전 건수 중앙값, 최근 실패와 원장의 열린 위반을 조회한다.",
    tags: ["운영자 수집 관제"],
    pathSchema: z.undefined(),
    querySchema: z.undefined(),
    bodySchema: z.undefined(),
    successResponses: {
      200: { description: "수집 관제 보드 조회 성공", schema: collectionBoardV1ResponseSchema },
    },
    problemResponses: operatorProblems,
  }),
  getCollectionSourceDetail: defineOperation({
    method: "get",
    versioning: { kind: "uri", prefix: "api", version: "1" },
    route: { resource: "operator", segments: ["collection-sources", pathParameter("collectionSourceId")] },
    operationId: "getCollectionSourceDetail",
    implementationOwner: "server",
    summary: "수집 모드 하나의 요약, 최근 회차 이력, 그 모드에 붙은 열린 위반과 30일 안에 닫힌 위반을 조회한다.",
    tags: ["운영자 수집 관제"],
    pathSchema: collectionSourcePathSchema,
    querySchema: z.undefined(),
    bodySchema: z.undefined(),
    successResponses: {
      200: { description: "수집 모드 상세 조회 성공", schema: collectionSourceDetailV1ResponseSchema },
    },
    problemResponses: {
      ...operatorProblems,
      400: { description: "경로 형식 오류", schema: problemDetailsSchema },
      404: { description: "그런 수집 소스·모드가 없음", schema: problemDetailsSchema },
    },
  }),
} as const;

export const operatorCollectionMonitorV1OperationRegistry = createOperationRegistry([
  operatorCollectionMonitorV1Operations.getCollectionBoard,
  operatorCollectionMonitorV1Operations.getCollectionSourceDetail,
] as const);

export { collectionBoardV1ResponseSchema, collectionSourceDetailV1ResponseSchema };

export type CollectionBoardV1Response = z.infer<typeof collectionBoardV1ResponseSchema>;
export type CollectionSourceDetailV1Response = z.infer<typeof collectionSourceDetailV1ResponseSchema>;
