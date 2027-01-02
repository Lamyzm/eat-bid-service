/** @module 책임: v1 오늘 전국 소식의 공고지역별 건수 읽기(`getIntakeRegionCounts`)의 semantic route와 상태별 공개 schema 계약을 소유한다(#1182). */
import { z } from "zod";

import { problemDetailsSchema, unauthenticatedProblemResponse } from "../../../common/problem-details";
import { createOperationRegistry, defineOperation } from "../../operation";
import { intakeRegionsV1ResponseSchema } from "./regions.response";

/**
 * 응답에 덧붙일 칸이다. 물은 요청에만 싣는다. 전국 소식 목록(`listIntakeFeed`)도 같은 값을 받는다.
 * - `collected` 결과와 개찰 줄이 담은 결과 수집의 범위(`meta.collected`, ADR 0140).
 */
export const INTAKE_NATIONAL_INCLUDES = ["collected"] as const;
export const intakeNationalIncludeSchema = z.preprocess(
  (value) => (value === undefined ? undefined : Array.isArray(value) ? value : [value]),
  z.array(z.enum(INTAKE_NATIONAL_INCLUDES)).min(1).max(INTAKE_NATIONAL_INCLUDES.length),
);

/**
 * 지역 건수만 받는 덧붙임이다. 목록에는 없다.
 * - `folded-sidos` 통합 코드에 더한 통합 전 시도(`sidos[].foldedSidos`, #1706).
 */
export const INTAKE_REGION_INCLUDES = [...INTAKE_NATIONAL_INCLUDES, "folded-sidos"] as const;
const intakeRegionIncludeSchema = z.preprocess(
  (value) => (value === undefined ? undefined : Array.isArray(value) ? value : [value]),
  z.array(z.enum(INTAKE_REGION_INCLUDES)).min(1).max(INTAKE_REGION_INCLUDES.length),
);

export const intakeRegionsQuerySchema = z.strictObject({ include: intakeRegionIncludeSchema.optional() }).meta({ id: "IntakeRegionsQuery" });
export type IntakeRegionsQuery = z.output<typeof intakeRegionsQuerySchema>;

/**
 * 입력은 덧붙일 칸(`include`)뿐이고 없어도 된다. 시도를 고를 때마다 다시 묻지 않게 전국의 시군구 건수를 한 번에 싣는다 — 시군구가 230곳
 * 남짓이라 한 응답에 담긴다. 계정과 무관한 공개 사실이라 사업장이 없거나 이용권이 없는 계정도 읽고, 오늘 수집과 같이 로그인 뒤에만 연다.
 *
 * 오늘 수집(`listTodayIntake`)과 개찰 예정(`getIntakeOpenings`)에 칸을 더하지 않고 새로 둔 까닭: 지도·타일·단추가 두 갈래의 수를 함께 쓰므로
 * 따로 부르면 서로 다른 순간의 수가 한 화면에 선다. 한 읽기가 두 갈래를 같은 snapshot에서 센다.
 */
export const intakeRegionsV1Operations = {
  getIntakeRegionCounts: defineOperation({
    method: "get",
    versioning: { kind: "uri", prefix: "api", version: "1" },
    route: { resource: "intake", segments: ["regions"] },
    operationId: "getIntakeRegionCounts",
    implementationOwner: "server",
    summary: "오늘(KST) 새 공고·결과·개찰 공고 수를 공고지역 시도와 시군구마다 센다.",
    tags: ["수집 표지"],
    pathSchema: z.undefined(),
    querySchema: intakeRegionsQuerySchema.default({}),
    bodySchema: z.undefined(),
    successResponses: { 200: { description: "공고지역별 건수 조회 성공", schema: intakeRegionsV1ResponseSchema } },
    problemResponses: {
      400: { description: "query가 유효하지 않음(모르는 덧붙임 값)", schema: problemDetailsSchema },
      ...unauthenticatedProblemResponse,
      500: { description: "예상하지 못한 서버 결함", schema: problemDetailsSchema },
      503: { description: "데이터베이스를 사용할 수 없음", schema: problemDetailsSchema },
    },
  }),
} as const;

export const intakeRegionsV1OperationRegistry = createOperationRegistry([intakeRegionsV1Operations.getIntakeRegionCounts] as const);
