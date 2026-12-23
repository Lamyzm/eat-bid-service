/**
 * @module 책임: 결과 화면 기간 집계(`getMyResultPeriods`) operation의 semantic route·query·상태별 schema를 소유한다.
 */
import { z } from "zod";

import { kstMonthTextSchema } from "../../../atoms/calendar";
import { problemDetailsSchema, unauthenticatedProblemResponse } from "../../../common/problem-details";
import { createOperationRegistry, defineOperation } from "../../operation";
import { bidBoardBusinessFilterSchema } from "./bid-board-conditions.query";
import { myResultPeriodsV1ResponseSchema, resultPeriodsFirstMonth } from "./result-periods.response";

/**
 * 기간 집계에 덧붙일 칸이다(#1244). 옛 web이 모르는 key를 받으면 strict parse에서 깨지므로 보낸 요청에만 싣는다. 한 값도 배열로 편다.
 * - `won-amount` figures마다 낙찰 금액 합(`wonAmount`). 결과 `그달 낙찰` 사업장별 표.
 * - `near-miss` 달·해·구간마다 아깝게 놓친 공고 수와 가장 가까운 공고(`nearMiss`). 결과 `아깝게 놓친 공고` 칸.
 * - `points` 센 구간의 공고 점(`points`). 같은 칸의 점 그림이고, 고른 기간으로 따로 부른다.
 * - `point-methods` 점의 사업장마다 방식 넷의 값(`points.rows[].mine[].methods`). 재생 값을 방식마다 고르므로 칸을 펼칠 때만 보낸다.
 *   `points`와 함께만 보낸다(400).
 */
export const MY_RESULT_PERIODS_INCLUDES = ["won-amount", "near-miss", "points", "point-methods"] as const;
export const myResultPeriodsIncludeSchema = z.preprocess(
  (value) => (value === undefined ? undefined : Array.isArray(value) ? value : [value]),
  z.array(z.enum(MY_RESULT_PERIODS_INCLUDES)).min(1).max(MY_RESULT_PERIODS_INCLUDES.length),
);

type ResultPeriodsRangeQuery = { fromMonth?: string; throughMonth?: string; daysOfMonth?: string; include?: readonly string[] };

/**
 * 두 끝을 함께 보내면 시간순이어야 하고, 구간 전체가 기록 첫 달보다 앞이면 셀 달이 없다 — 둘 다 화면의 결함이라 400으로 알린다. 이번 달보다
 * 뒤인 구간은 서버 시계가 있어야 가릴 수 있어 여기서 막지 않는다(서버가 이번 달로 바꿔 센다). `YYYY-MM`은 자릿수가 고정이라 글자 순서가 시간
 * 순서다(`kstMonthTextSchema`).
 */
function resultPeriodsRangeRule<Query extends ResultPeriodsRangeQuery>(ctx: z.core.ParsePayload<Query>): void {
  const { fromMonth, throughMonth, daysOfMonth } = ctx.value;
  if (fromMonth !== undefined && throughMonth !== undefined && fromMonth > throughMonth) {
    ctx.issues.push({ code: "custom", message: "기간은 시간순이어야 합니다.", input: ctx.value, path: ["throughMonth"] });
  } else if (throughMonth !== undefined && throughMonth < resultPeriodsFirstMonth) {
    ctx.issues.push({ code: "custom", message: `결과 기록은 ${resultPeriodsFirstMonth}부터입니다.`, input: ctx.value, path: ["throughMonth"] });
  }
  const include = ctx.value.include ?? [];
  if (include.includes("point-methods") && !include.includes("points")) {
    ctx.issues.push({ code: "custom", message: "점의 방식 값은 점과 함께 고릅니다.", input: ctx.value, path: ["include"] });
  }
  if (daysOfMonth === undefined) return;
  // 날짜별 숫자는 센 구간의 줄에서 낸다. 구간 밖이나 기록 첫 달 앞의 달을 고르면 줄이 없어 0건으로 보이므로 화면의 결함으로 알린다.
  const lower = fromMonth !== undefined && fromMonth > resultPeriodsFirstMonth ? fromMonth : resultPeriodsFirstMonth;
  if (daysOfMonth < lower || (throughMonth !== undefined && daysOfMonth > throughMonth)) {
    ctx.issues.push({ code: "custom", message: "날짜별 숫자의 달은 센 구간 안이어야 합니다.", input: ctx.value, path: ["daysOfMonth"] });
  }
}

/**
 * 사업장 조건과 셀 달 구간이다.
 *
 * - `businessId`: 보내지 않으면 계정의 활성 등록 사업장 전부이고, 하나라도 요청 계정의 것이 아니면 403이다(결과 장부와 같다).
 * - `fromMonth`·`throughMonth`: 양끝 달을 포함하는 opt-in 구간이다. `fromMonth`를 빼면 기록 첫 달(`resultPeriodsFirstMonth`)부터,
 *   `throughMonth`를 빼면 서버 시계의 이번 KST 달까지다. 기록 첫 달보다 이른 달은 기록 첫 달로, 이번 달보다 늦은 달은 이번 달로 바꿔 센다 —
 *   응답의 `fromMonth`·`throughMonth`가 실제로 센 구간이다. 둘 다 보내지 않으면 응답은 구간이 생기기 전과 같다(옛 web 보호,
 *   `time-and-value-contracts.md` §7 응답 key 호환).
 *
 * - `daysOfMonth`: 고른 달 하나의 날짜별 숫자를 함께 받는 opt-in이다. 센 구간 안의 달이어야 하고(400), 보내지 않으면 응답에 key가 없다. 홈
 *   `이번 달 낙찰` 칸의 날짜 머리를 지난달로 넘길 때 쓴다(PDR-0038 결정 9) — 홈과 같은 셈이라 같은 날이면 같은 숫자다.
 *
 * - `include`: 덧붙일 칸이다(`MY_RESULT_PERIODS_INCLUDES`). 보내지 않으면 응답에 key가 없다.
 *
 * 구간을 둔 까닭(#1223): 구간 없이 세면 2017년 12월부터 사업장마다 모든 회차를 읽는다. 결과 첫 화면은 고른 해만 읽고, 연도 목록과 전체 기간은
 * 사용자가 기간 단추에서 고를 때 구간 없이 읽는다 — 그래야 첫 접속 본문(ADR 0129 결정 7, 3초)에 9년 창 읽기가 들지 않는다.
 */
export const myResultPeriodsQuerySchema = z.strictObject({
  businessId: bidBoardBusinessFilterSchema.optional(),
  fromMonth: kstMonthTextSchema.optional(),
  throughMonth: kstMonthTextSchema.optional(),
  daysOfMonth: kstMonthTextSchema.optional(),
  include: myResultPeriodsIncludeSchema.optional(),
}).check(resultPeriodsRangeRule).meta({ id: "MyResultPeriodsQuery" });

/**
 * 결과 장부(`getMyAuctionLedger`)는 한 달씩 쪽으로 읽는다. 기간 단추의 달 격자·연도 목록·전체 기간 합계를 장부로 세면 100여 달을 따로 불러
 * web이 합치게 되므로 기간 집계를 따로 둔다. 셈은 장부와 같은 줄·같은 결과 말이라 같은 달이면 장부 결과 칩과 같은 숫자다.
 */
export const myResultPeriodsV1Operations = {
  getMyResultPeriods: defineOperation({
    method: "get",
    versioning: { kind: "uri", prefix: "api", version: "1" },
    route: { resource: "me", segments: ["result-periods"] },
    operationId: "getMyResultPeriods",
    implementationOwner: "server",
    summary: "계정의 고른 사업장들이 2017년 12월부터(고른 달 구간이 있으면 그 구간만) 넣은 공고를 달·해·구간 전체와 사업장마다 결과 갈래와 다시 계산한 값의 낙찰로 센다.",
    tags: ["내 계정과 조건"],
    pathSchema: z.undefined(),
    querySchema: myResultPeriodsQuerySchema.default({}),
    bodySchema: z.undefined(),
    successResponses: {
      200: { description: "기간 집계 조회 성공", schema: myResultPeriodsV1ResponseSchema },
    },
    problemResponses: {
      400: { description: "query가 유효하지 않음(시간순이 아니거나 기록 첫 달보다 앞에서 끝나는 달 구간, 구간 밖 날짜별 달, 점 없이 고른 점의 방식 값 포함)", schema: problemDetailsSchema },
      ...unauthenticatedProblemResponse,
      403: { description: "요청 계정의 사업장이 아닌 `businessId` 또는 계정 초기화 미완료", schema: problemDetailsSchema },
      500: { description: "예상하지 못한 서버 결함", schema: problemDetailsSchema },
      503: { description: "데이터베이스 또는 인증 의존성을 사용할 수 없음", schema: problemDetailsSchema },
    },
  }),
} as const;

export const myResultPeriodsV1OperationRegistry = createOperationRegistry([
  myResultPeriodsV1Operations.getMyResultPeriods,
] as const);

export type MyResultPeriodsQuery = z.output<typeof myResultPeriodsQuerySchema>;
