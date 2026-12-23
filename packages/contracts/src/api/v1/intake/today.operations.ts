/** @module 책임: v1 오늘 수집 읽기(`listTodayIntake`)의 semantic route·query와 상태별 공개 schema 계약을 소유한다(05 §5.5). */
import { z } from "zod";

import { positiveBigintTextSchema } from "../../../atoms/identifier";
import { problemDetailsSchema, unauthenticatedProblemResponse } from "../../../common/problem-details";
import { createOperationRegistry, defineOperation } from "../../operation";
import { eligibilityAreaFilterSchema, itemsFilterSchema, searchTextSchema } from "../auctions/list-open-auctions.query";
import { intakeRunIdSchema, intakeTodayKindSchema, intakeTodayV1ResponseSchema } from "./today.response";

/**
 * 응답에 덧붙일 칸이다. 이미 web이 부르는 operation이라 모두 묻는 요청에만 싣는다(time-and-value-contracts §7). 한 값도 배열로 편다 — 옛 web이
 * 보내는 `include=item` 한 값의 뜻은 그대로다.
 * - `item` 줄마다 품목 라벨(`itemLabel`).
 * - `recent` 회차 묶음 없이 받은 시각 늦은 순 최근 줄(`recent`)과 거름을 모두 통과한 전체 수. 홈 `방금 나온 결과`·`오늘 올라온 공고` 펼침(#1243).
 *   `sido`·`items`·`itemUnknown`·`q` 거름이 걸린다.
 * - `winners` 오늘 나온 결과 전체의 낙찰 업체 순위(`winners`, 결과 갈래만). 홈 `오늘 전국 낙찰 1위`.
 * - `item-counts` 오늘 새 공고의 품목 원자별 수(`itemCounts`, 새 공고 갈래만). 품목·이름·시도 거름과 상관없이 늘 오늘 전체로 센다.
 */
export const INTAKE_TODAY_INCLUDES = ["item", "recent", "winners", "item-counts"] as const;
const intakeTodayIncludeSchema = z.preprocess(
  (value) => (value === undefined ? undefined : Array.isArray(value) ? value : [value]),
  z.array(z.enum(INTAKE_TODAY_INCLUDES)).min(1).max(INTAKE_TODAY_INCLUDES.length),
);

/**
 * 품목 미표시(품목 원자를 하나도 관측하지 못한 공고) 거름이다. `include`는 고른 품목과 함께, `only`는 그 공고만이다(홈 `품목 미표시` 단추).
 * 열린 공고 목록의 `itemUnknown`(`include` 하나)과 달리 `only`가 있는 까닭은 이 화면이 품목 단추 옆에 미표시 단추를 따로 두기 때문이다.
 */
export const intakeTodayItemUnknownSchema = z.enum(["include", "only"]);

type IntakeTodayRuleQuery = { kind: string; include?: readonly string[]; items?: readonly string[]; itemUnknown?: string; q?: string };

/** 갈래에 없는 칸과 거름, 최근 목록 없이 보낸 거름은 400이다 — 조용히 무시하면 화면이 거른 줄을 받았다고 믿는다. */
function intakeTodayRule<Query extends IntakeTodayRuleQuery>(ctx: z.core.ParsePayload<Query>): void {
  const { kind, include = [], items, itemUnknown, q } = ctx.value;
  const filtered = items !== undefined || itemUnknown !== undefined || q !== undefined;
  if (kind === "notices" && include.includes("winners")) {
    ctx.issues.push({ code: "custom", message: "낙찰 업체 순위는 개찰 결과 갈래만 있습니다.", input: ctx.value, path: ["include"] });
  }
  if (kind === "results" && (include.includes("item-counts") || filtered)) {
    ctx.issues.push({ code: "custom", message: "품목·이름 거름과 품목 수는 새 공고 갈래만 있습니다.", input: ctx.value, path: ["kind"] });
  }
  if (filtered && !include.includes("recent")) {
    ctx.issues.push({ code: "custom", message: "품목·이름 거름은 최근 목록(include=recent)에만 겁니다.", input: ctx.value, path: ["include"] });
  }
  if (itemUnknown === "only" && items !== undefined) {
    ctx.issues.push({ code: "custom", message: "품목 미표시만 고르면 품목을 함께 보낼 수 없습니다.", input: ctx.value, path: ["items"] });
  }
}

/**
 * 갈래(`kind`)는 필수다 — 새 공고 칸과 개찰 결과 칸을 화면이 따로 부른다. `sido`는 eaT 공고지역 시도 code value id이고, `runId`는 그 회차의
 * 줄만 받을 때 쓴다. `cursor`는 앞 쪽 마지막 줄의 공고 id이며 그 줄이 오늘 줄에서 사라졌으면 400이다 — 빈 쪽으로 위장하면 "끝"과
 * "목록이 바뀜"을 가르지 못한다. `include=item`이면 줄마다 품목 라벨(`itemLabel`)을 싣는다 — 배포 중 옛 web이 모르는 key를 받지 않게
 * 요청한 쪽에만 싣는다(time-and-value-contracts §7).
 *
 * `items`·`itemUnknown`·`q`(학교 이름·제목·공고번호 찾기)는 새 공고 갈래의 최근 목록(`include=recent`)에만 걸린다. 회차 묶음 줄·회차 띠·
 * 시도별 건수·품목 수는 거르지 않는다 — 단추의 수가 누를 때마다 바뀌면 안 된다.
 *
 * `eligibilityArea`는 **참가제한지역** code value id 목록이며 `sido`(공고지역)와 다른 체계다. 보내면 그 코드를 하나라도 포함한 줄만 읽고
 * 회차 띠·시도별 건수·표본 수도 그 줄로 센다. 줄의 시도와 `bySido`는 거른 뒤에도 공고지역 시도이고, 거름 기준은 응답 `meta.eligibility`가
 * 말한다. 목록은 화면이 보낸다 — 서버가 계정에서 지역을 읽지 않으므로 응답은 계정과 무관한 공개 사실로 남는다. 안 보내면 지금과 같은 응답이다.
 * 코드 하나가 시도 전체 코드로 넓어지지 않는다: 저장된 집합 그대로가 거름이다(ADR 0048 결정 2). 시도 전체 코드를 연 공고를 함께 보려면 그
 * 코드를 목록에 넣는다.
 */
export const intakeTodayQuerySchema = z.strictObject({
  kind: intakeTodayKindSchema,
  sido: positiveBigintTextSchema.optional(),
  eligibilityArea: eligibilityAreaFilterSchema.optional(),
  runId: intakeRunIdSchema.optional(),
  cursor: positiveBigintTextSchema.optional(),
  include: intakeTodayIncludeSchema.optional(),
  items: itemsFilterSchema.optional(),
  itemUnknown: intakeTodayItemUnknownSchema.optional(),
  q: searchTextSchema.optional(),
}).check(intakeTodayRule).meta({ id: "IntakeTodayQuery" });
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
