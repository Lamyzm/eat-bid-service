/** @module 책임: v1 수집 표지 조회(`getIntakeStatus`)의 semantic route와 상태별 공개 schema 계약을 소유한다(ADR 0121 결정 4). */
import { z } from "zod";

import { problemDetailsSchema, unauthenticatedProblemResponse } from "../../../common/problem-details";
import { createOperationRegistry, defineOperation } from "../../operation";
import { intakeStatusV1ResponseSchema } from "./status.response";

/**
 * 응답에 덧붙일 칸이다. 화면이 30초마다 부르는 응답이라 옛 web이 모르는 key를 받지 않게 묻는 요청에만 싣는다(time-and-value-contracts §7).
 * - `visible-through` 활성 build가 담은 마지막 수집 회차의 끝난 시각(`visible.noticesThrough`·`resultsThrough`, 화면 `○○까지 반영`, #1243).
 */
export const INTAKE_STATUS_INCLUDES = ["visible-through"] as const;

export const intakeStatusQuerySchema = z.strictObject({
  include: z.preprocess(
    (value) => (value === undefined ? undefined : Array.isArray(value) ? value : [value]),
    z.array(z.enum(INTAKE_STATUS_INCLUDES)).min(1).max(INTAKE_STATUS_INCLUDES.length),
  ).optional(),
}).meta({ id: "IntakeStatusQuery" });
export type IntakeStatusQuery = z.output<typeof intakeStatusQuerySchema>;

/**
 * 입력은 덧붙일 칸(`include`)뿐이고 없어도 된다. 수집 상태는 계정과 무관한 공개 사실이지만 판단 재료 화면과 같이 로그인 뒤에만 연다. 화면이 30초마다 부르는
 * 가벼운 읽기라 `me`가 아니라 새 resource `intake`에 둔다 — 개인 응답 헤더가 붙지 않아야 한다.
 */
export const intakeV1Operations = {
  getIntakeStatus: defineOperation({
    method: "get",
    versioning: { kind: "uri", prefix: "api", version: "1" },
    route: { resource: "intake", segments: ["status"] },
    operationId: "getIntakeStatus",
    implementationOwner: "server",
    summary: "새 공고·개찰 결과 갈래마다 서버가 판정한 수집 상태, 마지막 발행 시각, 도는 회차 시작 시각과 화면이 읽는 활성 mart build를 조회한다.",
    tags: ["수집 표지"],
    pathSchema: z.undefined(),
    querySchema: intakeStatusQuerySchema.default({}),
    bodySchema: z.undefined(),
    successResponses: { 200: { description: "수집 표지 조회 성공", schema: intakeStatusV1ResponseSchema } },
    problemResponses: {
      400: { description: "query가 유효하지 않음(모르는 덧붙임 값)", schema: problemDetailsSchema },
      ...unauthenticatedProblemResponse,
      500: { description: "예상하지 못한 서버 결함", schema: problemDetailsSchema },
      503: { description: "수집 원장 또는 데이터베이스를 사용할 수 없음", schema: problemDetailsSchema },
    },
  }),
} as const;

export const intakeV1OperationRegistry = createOperationRegistry([intakeV1Operations.getIntakeStatus] as const);
