/**
 * @module 책임: 결과 공고 목록(`listMyResultAuctions`) operation의 semantic route·query·상태별 schema를 소유한다(#1244).
 */
import { z } from "zod";

import { kstMonthTextSchema } from "../../../atoms/calendar";
import { positiveBigintTextSchema } from "../../../atoms/identifier";
import { problemDetailsSchema, unauthenticatedProblemResponse } from "../../../common/problem-details";
import { createOperationRegistry, defineOperation } from "../../operation";
import { myAuctionLedgerResultSchema } from "./auction-ledger-mine.response";
import { bidBoardBusinessFilterSchema } from "./bid-board-conditions.query";
import { maxResultAuctionIds, myResultAuctionsV1ResponseSchema } from "./result-auctions.response";
import { resultPeriodsFirstMonth } from "./result-periods.response";
import { valueMethodSchema } from "./value-method-wins.response";

/**
 * 방식 하나로 견준 거름이다. `replay-only` 그 방식 값만 낙찰, `mine-only` 내 값만 낙찰, `both` 둘 다 낙찰, `differs` 앞의 둘(화면의
 * `결과가 달라진 공고`)이다. 뜻은 응답 `compare`의 건수와 같다.
 */
export const RESULT_AUCTION_COMPARES = ["replay-only", "mine-only", "both", "differs"] as const;
export const resultAuctionCompareFilterSchema = z.enum(RESULT_AUCTION_COMPARES).meta({ id: "ResultAuctionCompareFilter" });

/**
 * 덧붙일 칸이다.
 * - `counts` 공고 단위 결과 건수와 방식 넷의 비교 건수(`counts`·`compare`). 기간 전체를 방식 넷으로 세므로 거름 칩을 그릴 때만 보낸다 — 닫힌 칸과
 *   다음 쪽 읽기에는 필요 없다.
 * - `title` 줄마다 공고 제목(`title`). 품목을 적지 않은 공고가 무엇인지 제목으로 말하는 화면이 보낸다(#1180).
 */
export const MY_RESULT_AUCTIONS_INCLUDES = ["counts", "title"] as const;
export const myResultAuctionsIncludeSchema = z.preprocess(
  (value) => (value === undefined ? undefined : Array.isArray(value) ? value : [value]),
  z.array(z.enum(MY_RESULT_AUCTIONS_INCLUDES)).min(1).max(MY_RESULT_AUCTIONS_INCLUDES.length),
);

/** 공고 몇 개만 다시 읽는 id다. query string은 값 하나와 여럿을 구분하지 못해 배열로 편다. */
export const myResultAuctionIdsSchema = z.preprocess(
  (value) => (value === undefined ? undefined : Array.isArray(value) ? value : [value]),
  z.array(positiveBigintTextSchema).min(1).max(maxResultAuctionIds),
);

/**
 * 학교·기관 이름, 공고 제목, 공고번호, 품목 안의 낱말이다. 기간 전체의 이름을 읽게 하므로 길이를 묶고, 빈칸만 든 글은 받지 않는다 — 모든 공고에
 * 맞는데도 기간 전체의 이름을 읽게 된다.
 */
export const resultAuctionSearchSchema = z.string().min(1).max(60).regex(/\S/u);

type ResultAuctionsQuery = {
  fromMonth?: string;
  throughMonth?: string;
  result?: string;
  method?: string;
  compare?: string;
  q?: string;
  cursor?: string;
  ids?: readonly string[];
  include?: readonly string[];
};

/**
 * 결과 기간 집계와 같은 구간 규칙이고, 거름 둘(`result`·`compare`)은 하나만 고른다. 방식은 비교 거름에만 뜻이 있다. `ids` 다시 읽기는 쪽·거름·
 * 찾기·건수와 함께 오지 못한다 — 함께 오면 어느 쪽을 따랐는지 응답이 말하지 못한다. 줄에 칸을 더할 뿐인 `title`은 함께 온다. 모두 화면의 결함이라
 * 400이다.
 */
function resultAuctionsRule<Query extends ResultAuctionsQuery>(ctx: z.core.ParsePayload<Query>): void {
  const { fromMonth, throughMonth, result, method, compare, q, cursor, ids, include } = ctx.value;
  const issue = (message: string, path: string) => ctx.issues.push({ code: "custom", message, input: ctx.value, path: [path] });
  if (fromMonth !== undefined && throughMonth !== undefined && fromMonth > throughMonth) {
    issue("기간은 시간순이어야 합니다.", "throughMonth");
  } else if (throughMonth !== undefined && throughMonth < resultPeriodsFirstMonth) {
    issue(`결과 기록은 ${resultPeriodsFirstMonth}부터입니다.`, "throughMonth");
  }
  if (result !== undefined && compare !== undefined) issue("결과 거름과 비교 거름은 하나만 고릅니다.", "compare");
  if (method !== undefined && compare === undefined) issue("방식은 비교 거름과 함께 고릅니다.", "method");
  if (ids === undefined) return;
  const pageOrFilter = cursor !== undefined || result !== undefined || compare !== undefined || q !== undefined
    || include?.includes("counts") === true;
  if (pageOrFilter) issue("다시 읽기는 쪽·거름·찾기·건수와 함께 보내지 않습니다.", "ids");
}

/**
 * 사업장 조건, 셀 달 구간, 거름과 쪽이다.
 *
 * - `businessId`: 보내지 않으면 계정의 활성 등록 사업장 전부이고, 하나라도 요청 계정의 것이 아니면 403이다.
 * - `fromMonth`·`throughMonth`: 결과 기간 집계와 같다. `fromMonth`를 빼면 기록 첫 달(2017년 12월)부터, `throughMonth`를 빼면 이번 KST 달까지다.
 * - `result`: 공고 결과 하나만 남긴다(응답 줄의 `result`).
 * - `compare`·`method`: 그 방식(기본 `selected`)으로 견준 거름이다.
 * - `q`: 학교·기관 이름, 공고 제목, 공고번호, 품목에서 찾는다. 빈칸으로 나눈 낱말이 모두 어느 칸에든 들어 있어야 맞는다.
 * - `cursor`: 앞 쪽의 `nextCursor`다. 그 공고가 목록에서 사라졌으면 400이다 — 빈 쪽으로 위장하면 "끝"과 "목록이 바뀜"을 가르지 못한다.
 * - `ids`: 센 구간 안에서 이 공고들만 다시 읽는다(카드, 주소로 바로 열기, 점 그림의 옆 공고). 내 사업장이 넣지 않은 공고는 싣지 않는다.
 * - `include`: 덧붙일 칸이다(`MY_RESULT_AUCTIONS_INCLUDES`).
 */
export const myResultAuctionsQuerySchema = z.strictObject({
  businessId: bidBoardBusinessFilterSchema.optional(),
  fromMonth: kstMonthTextSchema.optional(),
  throughMonth: kstMonthTextSchema.optional(),
  result: myAuctionLedgerResultSchema.optional(),
  method: valueMethodSchema.optional(),
  compare: resultAuctionCompareFilterSchema.optional(),
  q: resultAuctionSearchSchema.optional(),
  cursor: positiveBigintTextSchema.optional(),
  ids: myResultAuctionIdsSchema.optional(),
  include: myResultAuctionsIncludeSchema.optional(),
}).check(resultAuctionsRule).meta({ id: "MyResultAuctionsQuery" });

/**
 * 계정 장부는 한 줄이 공고 × 사업장이고 한 달씩이라 결과 화면의 공고 단위 거름·건수와 연·전체 기간을 내지 못한다. 결과 기간 집계와 같은 공고
 * 칸에서 공고 한 줄씩 편다 — 같은 구간이면 `counts`가 결과 기간 집계의 갈래 수와 같다.
 */
export const myResultAuctionsV1Operations = {
  listMyResultAuctions: defineOperation({
    method: "get",
    versioning: { kind: "uri", prefix: "api", version: "1" },
    route: { resource: "me", segments: ["result-auctions"] },
    operationId: "listMyResultAuctions",
    implementationOwner: "server",
    summary: "계정의 고른 사업장들이 고른 달 구간(기본은 2017년 12월부터)에 넣은 공고를 공고 한 줄씩 결과·내 값·방식별 값과 함께 쪽으로 낸다.",
    tags: ["내 계정과 조건"],
    pathSchema: z.undefined(),
    querySchema: myResultAuctionsQuerySchema.default({}),
    bodySchema: z.undefined(),
    successResponses: {
      200: { description: "결과 공고 목록 조회 성공", schema: myResultAuctionsV1ResponseSchema },
    },
    problemResponses: {
      400: { description: "query가 유효하지 않음(시간순이 아닌 구간, 기록 첫 달보다 앞에서 끝나는 구간, 거름 둘을 함께 고름, 비교 없는 방식, 쪽·거름과 함께 보낸 다시 읽기, 사라진 쪽 키 포함)", schema: problemDetailsSchema },
      ...unauthenticatedProblemResponse,
      403: { description: "요청 계정의 사업장이 아닌 `businessId` 또는 계정 초기화 미완료", schema: problemDetailsSchema },
      500: { description: "예상하지 못한 서버 결함", schema: problemDetailsSchema },
      503: { description: "데이터베이스 또는 인증 의존성을 사용할 수 없음", schema: problemDetailsSchema },
    },
  }),
} as const;

export const myResultAuctionsV1OperationRegistry = createOperationRegistry([
  myResultAuctionsV1Operations.listMyResultAuctions,
] as const);

export type MyResultAuctionsQuery = z.output<typeof myResultAuctionsQuerySchema>;
