/**
 * @module 책임: v1 개찰 하루(`getOpeningDay`)와 개찰일 목록(`listOpeningDays`) 조회의 semantic route와 입력·상태별 공개 schema 계약을 소유한다
 * (ADR 0134 결정 3).
 */
import { z } from "zod";

import { kstDateTextSchema } from "../../../atoms/calendar";
import { positiveBigintTextSchema } from "../../../atoms/identifier";
import { problemDetailsSchema, unauthenticatedProblemResponse } from "../../../common/problem-details";
import { createOperationRegistry, defineOperation, pathParameter } from "../../operation";
import { openingDayV1ResponseSchema } from "./get-opening-day.response";
import { openingDaysV1ResponseSchema } from "./list-opening-days.response";

/**
 * 날짜는 개찰 **예정**일(KST)이다. 달력에 없는 날(2월 30일)은 400이다. `getOpeningDay`는 `listOpeningDays`의 첫날보다 이른 날도 400이다
 * (ADR 0134 결정 6).
 */
export const openingDayPathSchema = z.strictObject({ day: kstDateTextSchema });

/** `sido`는 eaT 공고지역 시도 code value id 하나다. 빼면 전국이다. 참가제한지역 코드가 아니다(AGENTS 6). */
export const openingDayQuerySchema = z.strictObject({
  sido: positiveBigintTextSchema.optional(),
}).meta({ id: "OpeningDayQuery" });

/**
 * 지난 개찰의 명단은 eaT가 공개한 사실이라 로그인만 묻고 이용권은 묻지 않는다(ADR 0134 결정 6). 명단 공개 전 공고의 넣은 값·예정가격·업체 수는
 * 어떤 입력으로도 나가지 않는다 — 그 상태의 줄에는 칸 자체가 없다.
 */
export const openingDayV1Operations = {
  listOpeningDays: defineOperation({
    method: "get",
    versioning: { kind: "uri", prefix: "api", version: "1" },
    route: { resource: "opening-days", segments: [] },
    operationId: "listOpeningDays",
    implementationOwner: "server",
    summary: "최근 366일(KST) 가운데 개찰 공고가 있는 날마다 전국과 공고지역 시도별 공고 수, 낙찰이 나온 공고 수를 조회한다.",
    tags: ["공고와 분석"],
    pathSchema: z.undefined(),
    querySchema: z.undefined(),
    bodySchema: z.undefined(),
    successResponses: { 200: { description: "개찰일 목록 조회 성공", schema: openingDaysV1ResponseSchema } },
    problemResponses: {
      ...unauthenticatedProblemResponse,
      500: { description: "예상하지 못한 서버 결함", schema: problemDetailsSchema },
      503: { description: "데이터베이스를 사용할 수 없음", schema: problemDetailsSchema },
    },
  }),
  getOpeningDay: defineOperation({
    method: "get",
    versioning: { kind: "uri", prefix: "api", version: "1" },
    route: { resource: "opening-days", segments: [pathParameter("day")] },
    operationId: "getOpeningDay",
    implementationOwner: "server",
    summary: "하루(KST) 개찰 공고마다 상태·학교·품목·지역·기초금액과, 명단이 공개됐으면 하한·낙찰·업체 수·하한과의 거리로 적은 넣은 값을 조회한다. 공고지역 시도로 고를 수 있다.",
    tags: ["공고와 분석"],
    pathSchema: openingDayPathSchema,
    querySchema: openingDayQuerySchema.default({}),
    bodySchema: z.undefined(),
    successResponses: { 200: { description: "개찰 하루 조회 성공", schema: openingDayV1ResponseSchema } },
    problemResponses: {
      400: { description: "날짜 또는 시도 코드가 유효하지 않거나, 날짜가 개찰일 목록의 첫날(최근 366일)보다 이름", schema: problemDetailsSchema },
      ...unauthenticatedProblemResponse,
      500: { description: "예상하지 못한 서버 결함 또는 하루 공고 상한 초과", schema: problemDetailsSchema },
      503: { description: "데이터베이스를 사용할 수 없음", schema: problemDetailsSchema },
    },
  }),
} as const;

export const openingDayV1OperationRegistry = createOperationRegistry([
  openingDayV1Operations.listOpeningDays,
  openingDayV1Operations.getOpeningDay,
] as const);
