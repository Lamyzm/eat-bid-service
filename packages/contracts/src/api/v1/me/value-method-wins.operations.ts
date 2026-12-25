/**
 * @module 책임: 값 방식 집계(`getMyValueMethodWins`) operation의 semantic route·query·상태별 schema를 소유한다(#1241).
 */
import { z } from "zod";

import { kstMonthTextSchema } from "../../../atoms/calendar";
import { positiveBigintTextSchema } from "../../../atoms/identifier";
import { problemDetailsSchema, unauthenticatedProblemResponse } from "../../../common/problem-details";
import { createOperationRegistry, defineOperation } from "../../operation";
import { bidBoardBusinessFilterSchema } from "./bid-board-conditions.query";
import { resultPeriodsFirstMonth } from "./result-periods.response";
import { myValueMethodWinsV1ResponseSchema, valueMethodSchema } from "./value-method-wins.response";

/**
 * 값 방식 집계에 덧붙일 칸이다(#1244). 보낸 요청에만 싣는다. 한 값도 배열로 편다.
 * - `businesses` 사업장마다 방식 넷의 견준 공고·낙찰 수(`businesses`). 결과 `그달 낙찰` 사업장별 표의 eatbid 열.
 * - `years` 방식마다 해마다 숫자(`methods[].years`). 결과 `월별 낙찰`의 연도별 표.
 * - `title` 놓친 공고 줄의 공고 제목(`missed.rows[].title`, #1182). 품목이 적히지 않은 공고를 화면이 제목으로 가린다.
 * - `selected-source` 그 달 선정 줄이 어느 방식의 줄과 똑같은지(`selectedSource`, #1416). 화면이 `eatbid 추천`과 그 방식을 한 줄로 합칠지 정한다.
 */
export const MY_VALUE_METHOD_WINS_INCLUDES = ["businesses", "years", "title", "selected-source"] as const;
export const myValueMethodWinsIncludeSchema = z.preprocess(
  (value) => (value === undefined ? undefined : Array.isArray(value) ? value : [value]),
  z.array(z.enum(MY_VALUE_METHOD_WINS_INCLUDES)).min(1).max(MY_VALUE_METHOD_WINS_INCLUDES.length),
);

type ValueMethodWinsQuery = { fromMonth?: string; throughMonth?: string; missedMethod?: string; cursor?: string };

/** 결과 기간 집계와 같은 구간 규칙이고, 놓친 공고 쪽 키는 방식을 고른 요청에만 뜻이 있다. */
function valueMethodWinsRule<Query extends ValueMethodWinsQuery>(ctx: z.core.ParsePayload<Query>): void {
  const { fromMonth, throughMonth, missedMethod, cursor } = ctx.value;
  if (fromMonth !== undefined && throughMonth !== undefined && fromMonth > throughMonth) {
    ctx.issues.push({ code: "custom", message: "기간은 시간순이어야 합니다.", input: ctx.value, path: ["throughMonth"] });
  } else if (throughMonth !== undefined && throughMonth < resultPeriodsFirstMonth) {
    ctx.issues.push({ code: "custom", message: `결과 기록은 ${resultPeriodsFirstMonth}부터입니다.`, input: ctx.value, path: ["throughMonth"] });
  }
  if (cursor !== undefined && missedMethod === undefined) {
    ctx.issues.push({ code: "custom", message: "쪽 키는 놓친 공고 방식과 함께 보냅니다.", input: ctx.value, path: ["cursor"] });
  }
}

/**
 * 사업장 조건, 셀 달 구간, 놓친 공고 목록이다.
 *
 * - `businessId`: 보내지 않으면 계정의 활성 등록 사업장 전부이고, 하나라도 요청 계정의 것이 아니면 403이다.
 * - `fromMonth`·`throughMonth`: `throughMonth`를 빼면 이번 KST 달, `fromMonth`를 빼면 끝 달까지 12달이다(낙찰 업체 순위와 같은 규칙).
 * - `missedMethod`: 이 방식 줄의 놓친 공고 한 쪽(응답 `missed`)을 함께 낸다. 어느 줄의 목록을 펼칠지일 뿐 투찰 방식을 고르는 값이 아니다.
 * - `cursor`: 앞 쪽의 `nextCursor`다. 그 공고가 목록에서 사라졌으면 400이다 — 빈 쪽으로 위장하면 "끝"과 "목록이 바뀜"을 가르지 못한다.
 * - `include`: 덧붙일 칸이다(`MY_VALUE_METHOD_WINS_INCLUDES`). 보내지 않으면 응답에 key가 없다.
 */
export const myValueMethodWinsQuerySchema = z.strictObject({
  businessId: bidBoardBusinessFilterSchema.optional(),
  fromMonth: kstMonthTextSchema.optional(),
  throughMonth: kstMonthTextSchema.optional(),
  missedMethod: valueMethodSchema.optional(),
  cursor: positiveBigintTextSchema.optional(),
  include: myValueMethodWinsIncludeSchema.optional(),
}).check(valueMethodWinsRule).meta({ id: "MyValueMethodWinsQuery" });

/**
 * 장부·홈의 다시 계산한 값은 그 달 선정 방식 하나뿐이라 방식마다의 표를 그리려면 공고마다 방식 값을 따로 불러 web이 세야 한다. 결과 기간
 * 집계와 같은 공고 칸에서 방식마다 세어 한 번에 낸다. 펼칠 때만 부른다 — 첫 접속 `getMyHome`에는 넣지 않는다.
 */
export const myValueMethodWinsV1Operations = {
  getMyValueMethodWins: defineOperation({
    method: "get",
    versioning: { kind: "uri", prefix: "api", version: "1" },
    route: { resource: "me", segments: ["value-method-wins"] },
    operationId: "getMyValueMethodWins",
    implementationOwner: "server",
    summary: "계정의 고른 사업장들이 고른 달 구간(기본은 이번 달까지 12달)에 넣은 공고를 값 방식마다 견준 공고·낙찰·놓친 공고 중 낙찰·금액으로 센다.",
    tags: ["내 계정과 조건"],
    pathSchema: z.undefined(),
    querySchema: myValueMethodWinsQuerySchema.default({}),
    bodySchema: z.undefined(),
    successResponses: {
      200: { description: "값 방식 집계 조회 성공", schema: myValueMethodWinsV1ResponseSchema },
    },
    problemResponses: {
      400: { description: "query가 유효하지 않음(시간순이 아닌 구간, 기록 첫 달보다 앞에서 끝나는 구간, 방식 없는 쪽 키, 사라진 쪽 키 포함)", schema: problemDetailsSchema },
      ...unauthenticatedProblemResponse,
      403: { description: "요청 계정의 사업장이 아닌 `businessId` 또는 계정 초기화 미완료", schema: problemDetailsSchema },
      500: { description: "예상하지 못한 서버 결함", schema: problemDetailsSchema },
      503: { description: "데이터베이스 또는 인증 의존성을 사용할 수 없음", schema: problemDetailsSchema },
    },
  }),
} as const;

export const myValueMethodWinsV1OperationRegistry = createOperationRegistry([
  myValueMethodWinsV1Operations.getMyValueMethodWins,
] as const);

export type MyValueMethodWinsQuery = z.output<typeof myValueMethodWinsQuerySchema>;
