/**
 * @module 책임: 넣을 공고 보이는 쪽 값(`getMyNoticeValues`) operation의 semantic route·query·상태별 schema를 소유한다(#1246).
 */
import { z } from "zod";

import { positiveBigintTextSchema } from "../../../atoms/identifier";
import { problemDetailsSchema, unauthenticatedProblemResponse } from "../../../common/problem-details";
import { createOperationRegistry, defineOperation } from "../../operation";
import { bidBoardBusinessFilterSchema } from "./bid-board-conditions.query";
import { maxNoticeValueIds, myNoticeValuesV1ResponseSchema } from "./notice-values.response";

/** 값을 물을 열린 공고 id다. query string은 값 하나와 여럿을 구분하지 못해 배열로 편다. */
export const noticeValueIdsSchema = z.preprocess(
  (value) => (value === undefined ? undefined : Array.isArray(value) ? value : [value]),
  z.array(positiveBigintTextSchema).min(1).max(maxNoticeValueIds),
);

/**
 * 덧붙일 것이다. `value-models`는 카드의 방식별 값(보기만)이다. `not-opened`를 보내면 공고를 열어야 정해지는 값의 칸과 까닭을 `not-computed` 대신
 * `not-opened`로 받는다(ADR 0142). 한 값도 배열로 편다.
 */
export const MY_NOTICE_VALUES_INCLUDES = ["value-models", "not-opened"] as const;
export const myNoticeValuesIncludeSchema = z.preprocess(
  (value) => (value === undefined ? undefined : Array.isArray(value) ? value : [value]),
  z.array(z.enum(MY_NOTICE_VALUES_INCLUDES)).min(1).max(MY_NOTICE_VALUES_INCLUDES.length),
);

type NoticeValuesQuery = { ids?: readonly string[]; include?: readonly string[] };

/** 방식별 값은 고른 공고 하나의 카드에만 쓴다. 쪽 전체에 물으면 방식 셋의 값과 성적을 100건 × 사업장 수만큼 만든다. */
function noticeValuesRule<Query extends NoticeValuesQuery>(ctx: z.core.ParsePayload<Query>): void {
  if (ctx.value.include?.includes("value-models") === true && (ctx.value.ids?.length ?? 0) !== 1) {
    ctx.issues.push({ code: "custom", message: "방식별 값은 공고 하나에만 묻습니다.", input: ctx.value, path: ["include"] });
  }
}

/**
 * - `ids`: 보이는 쪽의 열린 공고 id(1~100).
 * - `businessId`: 보내지 않으면 계정의 활성 등록 사업장 전부이고, 하나라도 요청 계정의 것이 아니면 403이다.
 * - `include`: 덧붙일 칸이다(`MY_NOTICE_VALUES_INCLUDES`).
 */
export const myNoticeValuesQuerySchema = z.strictObject({
  ids: noticeValueIdsSchema,
  businessId: bidBoardBusinessFilterSchema.optional(),
  include: myNoticeValuesIncludeSchema.optional(),
}).check(noticeValuesRule).meta({ id: "MyNoticeValuesQuery" });

/**
 * 넣을 공고 목록은 공개 사실(`listOpenAuctions`)이고 값은 계정 이용권에 걸린 개인 응답이라 나눈다(ADR 0129 결정 1). 화면은 보이는 쪽 id로 이
 * operation을 부른다 — 마감 전 공고 전부의 값을 미리 계산하지 않는다(#1246 값 칸 범위).
 */
export const myNoticeValuesV1Operations = {
  getMyNoticeValues: defineOperation({
    method: "get",
    versioning: { kind: "uri", prefix: "api", version: "1" },
    route: { resource: "me", segments: ["notice-values"] },
    operationId: "getMyNoticeValues",
    implementationOwner: "server",
    summary: "넣을 공고의 보이는 쪽(최대 100건)마다 전국 규칙 값과 계정의 고른 사업장마다 값 칸, 표 한 칸에 보일 값을 낸다. 이용권이 없으면 값을 싣지 않는다.",
    tags: ["내 계정과 조건"],
    pathSchema: z.undefined(),
    querySchema: myNoticeValuesQuerySchema,
    bodySchema: z.undefined(),
    successResponses: {
      200: { description: "보이는 쪽 값 조회 성공. 이용권이 없으면 값 칸이 `no-pass`다", schema: myNoticeValuesV1ResponseSchema },
    },
    problemResponses: {
      400: { description: "query가 유효하지 않음(공고 id 없음·100건 넘음, 공고 여럿에 물은 방식별 값 포함)", schema: problemDetailsSchema },
      ...unauthenticatedProblemResponse,
      403: { description: "요청 계정의 사업장이 아닌 `businessId` 또는 계정 초기화 미완료", schema: problemDetailsSchema },
      500: { description: "예상하지 못한 서버 결함", schema: problemDetailsSchema },
      503: { description: "데이터베이스 또는 인증 의존성을 사용할 수 없음", schema: problemDetailsSchema },
    },
  }),
} as const;

export const myNoticeValuesV1OperationRegistry = createOperationRegistry([
  myNoticeValuesV1Operations.getMyNoticeValues,
] as const);

export type MyNoticeValuesQuery = z.output<typeof myNoticeValuesQuerySchema>;
