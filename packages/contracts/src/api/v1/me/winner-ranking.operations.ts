/**
 * @module 책임: 내가 넣은 공고의 낙찰 업체 순위(`getMyWinnerRanking`) operation의 semantic route·query·상태별 schema를 소유한다(#1242).
 */
import { z } from "zod";

import { kstMonthTextSchema } from "../../../atoms/calendar";
import { positiveBigintTextSchema } from "../../../atoms/identifier";
import { problemDetailsSchema, unauthenticatedProblemResponse } from "../../../common/problem-details";
import { createOperationRegistry, defineOperation } from "../../operation";
import { bidBoardBusinessFilterSchema } from "./bid-board-conditions.query";
import { resultPeriodsFirstMonth } from "./result-periods.response";
import { myWinnerRankingV1ResponseSchema } from "./winner-ranking.response";

/**
 * 응답에 덧붙일 칸이다. 한 값도 배열로 편다.
 * - `cumulative` 달마다 누적 순위와 선 그림 수(홈 `낙찰 1위 업체` 펼침). 누적 셈이 달마다 순위를 다시 매기므로 묻는 요청에만 한다.
 * - `collected` 회차 요약 숫자가 담은 결과 수집의 범위(`basis.collected`, ADR 0140).
 * - `title` 고른 업체의 공고(`winner.auctions`)마다 공고 제목. 품목을 적지 않은 공고가 무엇인지 제목으로 말하는 화면이 보낸다(#1180).
 */
export const MY_WINNER_RANKING_INCLUDES = ["cumulative", "collected", "title"] as const;
export const myWinnerRankingIncludeSchema = z.preprocess(
  (value) => (value === undefined ? undefined : Array.isArray(value) ? value : [value]),
  z.array(z.enum(MY_WINNER_RANKING_INCLUDES)).min(1).max(MY_WINNER_RANKING_INCLUDES.length),
);

type WinnerRankingRangeQuery = { fromMonth?: string; throughMonth?: string };

/** 결과 기간 집계와 같은 구간 규칙이다. 두 끝이 시간순이 아니거나 구간 전체가 기록 첫 달보다 앞이면 셀 달이 없어 400이다. */
function winnerRankingRangeRule<Query extends WinnerRankingRangeQuery>(ctx: z.core.ParsePayload<Query>): void {
  const { fromMonth, throughMonth } = ctx.value;
  if (fromMonth !== undefined && throughMonth !== undefined && fromMonth > throughMonth) {
    ctx.issues.push({ code: "custom", message: "기간은 시간순이어야 합니다.", input: ctx.value, path: ["throughMonth"] });
  } else if (throughMonth !== undefined && throughMonth < resultPeriodsFirstMonth) {
    ctx.issues.push({ code: "custom", message: `결과 기록은 ${resultPeriodsFirstMonth}부터입니다.`, input: ctx.value, path: ["throughMonth"] });
  }
}

/**
 * 사업장 조건과 셀 달 구간이다.
 *
 * - `businessId`: 보내지 않으면 계정의 활성 등록 사업장 전부이고, 하나라도 요청 계정의 것이 아니면 403이다.
 * - `fromMonth`·`throughMonth`: 양끝 달을 포함한다. `throughMonth`를 빼면 서버 시계의 이번 KST 달, `fromMonth`를 빼면 끝 달까지 12달이다(홈
 *   기본 칸). 기록 첫 달보다 이른 달은 기록 첫 달로, 이번 달보다 늦은 달은 이번 달로 바꿔 센다 — 응답의 두 끝이 실제로 센 구간이다.
 * - `winnerId`: 고른 업체가 이 구간에 낙찰한 내 공고(`winner`)를 함께 낸다(결과 펼침의 표).
 */
export const myWinnerRankingQuerySchema = z.strictObject({
  businessId: bidBoardBusinessFilterSchema.optional(),
  fromMonth: kstMonthTextSchema.optional(),
  throughMonth: kstMonthTextSchema.optional(),
  include: myWinnerRankingIncludeSchema.optional(),
  winnerId: positiveBigintTextSchema.optional(),
}).check(winnerRankingRangeRule).meta({ id: "MyWinnerRankingQuery" });

/**
 * 순위를 장부(`getMyAuctionLedger`)로 세면 화면이 12달을 한 달씩 불러 업체마다 합쳐야 한다. 결과 기간 집계와 같은 공고 칸에서 낙찰 업체를
 * 세어 한 번에 낸다 — 같은 구간이면 `entered`가 결과 화면의 넣은 공고와 같다.
 */
export const myWinnerRankingV1Operations = {
  getMyWinnerRanking: defineOperation({
    method: "get",
    versioning: { kind: "uri", prefix: "api", version: "1" },
    route: { resource: "me", segments: ["winner-ranking"] },
    operationId: "getMyWinnerRanking",
    implementationOwner: "server",
    summary: "계정의 고른 사업장들이 고른 달 구간(기본은 이번 달까지 12달)에 넣은 공고를 낙찰 업체마다 공고 단위로 세어 순위를 낸다.",
    tags: ["내 계정과 조건"],
    pathSchema: z.undefined(),
    querySchema: myWinnerRankingQuerySchema.default({}),
    bodySchema: z.undefined(),
    successResponses: {
      200: { description: "낙찰 업체 순위 조회 성공", schema: myWinnerRankingV1ResponseSchema },
    },
    problemResponses: {
      400: { description: "query가 유효하지 않음(시간순이 아니거나 기록 첫 달보다 앞에서 끝나는 달 구간 포함)", schema: problemDetailsSchema },
      ...unauthenticatedProblemResponse,
      403: { description: "요청 계정의 사업장이 아닌 `businessId` 또는 계정 초기화 미완료", schema: problemDetailsSchema },
      500: { description: "예상하지 못한 서버 결함", schema: problemDetailsSchema },
      503: { description: "데이터베이스 또는 인증 의존성을 사용할 수 없음", schema: problemDetailsSchema },
    },
  }),
} as const;

export const myWinnerRankingV1OperationRegistry = createOperationRegistry([
  myWinnerRankingV1Operations.getMyWinnerRanking,
] as const);

export type MyWinnerRankingQuery = z.output<typeof myWinnerRankingQuerySchema>;
