/** @module 책임: v1 오늘 수집 읽기(`listTodayIntake`)의 semantic route·query와 상태별 공개 schema 계약을 소유한다(05 §5.5). */
import { z } from "zod";

import { positiveBigintTextSchema } from "../../../atoms/identifier";
import { problemDetailsSchema, unauthenticatedProblemResponse } from "../../../common/problem-details";
import { createOperationRegistry, defineOperation } from "../../operation";
import { intakeRunIdSchema, intakeTodayKindSchema, intakeTodayV1ResponseSchema } from "./today.response";

/**
 * 갈래(`kind`)는 필수다 — 새 공고 칸과 개찰 결과 칸을 화면이 따로 부른다. `sido`는 eaT 공고지역 시도 code value id이고, `runId`는 그 회차의
 * 줄만 받을 때 쓴다. `cursor`는 앞 쪽 마지막 줄의 공고 id이며 그 줄이 오늘 줄에서 사라졌으면 400이다 — 빈 쪽으로 위장하면 "끝"과
 * "목록이 바뀜"을 가르지 못한다. `include=item`이면 줄마다 품목 라벨(`itemLabel`)을 싣는다 — 배포 중 옛 web이 모르는 key를 받지 않게
 * 요청한 쪽에만 싣는다(time-and-value-contracts §7).
 */
export const intakeTodayQuerySchema = z.strictObject({
  kind: intakeTodayKindSchema,
  sido: positiveBigintTextSchema.optional(),
  runId: intakeRunIdSchema.optional(),
  cursor: positiveBigintTextSchema.optional(),
  include: z.literal("item").optional(),
}).meta({ id: "IntakeTodayQuery" });
export type IntakeTodayQuery = z.infer<typeof intakeTodayQuerySchema>;

/**
 * 계정과 무관한 공개 사실이지만 판단 재료 화면과 같이 로그인 뒤에만 연다. 수집 표지와 같은 resource `intake`에 둔다 — 개인 응답 헤더가
 * 붙지 않아야 한다.
 */
export const intakeTodayV1Operations = {
  listTodayIntake: defineOperation({
    method: "get",
    versioning: { kind: "uri", prefix: "api", version: "1" },
    route: { resource: "intake", segments: ["today"] },
    operationId: "listTodayIntake",
    implementationOwner: "server",
    summary: "오늘(KST) 들어온 새 공고 또는 개찰 결과를 회차 묶음으로 20줄씩 내고, 오늘 회차 띠와 시도별 건수, 계보를 함께 싣는다.",
    tags: ["수집 표지"],
    pathSchema: z.undefined(),
    querySchema: intakeTodayQuerySchema,
    bodySchema: z.undefined(),
    successResponses: { 200: { description: "오늘 수집 조회 성공", schema: intakeTodayV1ResponseSchema } },
    problemResponses: {
      400: { description: "query가 유효하지 않거나 `cursor`의 줄이 오늘 줄에 없음", schema: problemDetailsSchema },
      ...unauthenticatedProblemResponse,
      500: { description: "예상하지 못한 서버 결함", schema: problemDetailsSchema },
      503: { description: "수집 원장 또는 데이터베이스를 사용할 수 없음", schema: problemDetailsSchema },
    },
  }),
} as const;

export const intakeTodayV1OperationRegistry = createOperationRegistry([intakeTodayV1Operations.listTodayIntake] as const);
