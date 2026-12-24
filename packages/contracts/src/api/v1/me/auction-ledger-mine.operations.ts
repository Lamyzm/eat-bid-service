/**
 * @module 책임: 결과 화면 `내 공고`의 계정 단위 장부(`getMyAuctionLedger`)와 그 바뀐 줄(`listMyAuctionLedgerArrivals`) operation의
 * semantic route·query·상태별 schema를 소유한다.
 */
import { z } from "zod";

import { kstDateTextSchema, kstMonthTextSchema } from "../../../atoms/calendar";
import { positiveBigintTextSchema } from "../../../atoms/identifier";
import { problemDetailsSchema, unauthenticatedProblemResponse } from "../../../common/problem-details";
import { createOperationRegistry, defineOperation } from "../../operation";
import { maxMyAuctionLedgerArrivals, myAuctionLedgerArrivalsV1ResponseSchema } from "./auction-ledger-arrivals.response";
import { myAuctionLedgerResultSchema, myAuctionLedgerV1ResponseSchema } from "./auction-ledger-mine.response";
import { bidBoardBusinessFilterSchema, bidBoardSearchSchema } from "./bid-board-conditions.query";

/**
 * 쪽 키다. 앞 쪽 마지막 줄의 `<공고 id>-<사업장 id>`이며 서버가 그 줄 다음부터 낸다. 그 줄이 장부에서 사라졌으면 400이다 — 빈 쪽으로
 * 위장하면 "끝"과 "장부가 바뀜"을 가르지 못한다.
 */
export const myAuctionLedgerCursorSchema = z.string().regex(/^[1-9][0-9]{0,18}-[1-9][0-9]{0,18}$/);

/** 바뀐 줄 다시 읽기의 공고 id다. 화면이 줄을 바꿔 끼울 때만 보내고, 그때는 쪽을 나누지 않는다. */
export const myAuctionLedgerRereadIdsSchema = z.preprocess(
  (value) => (value === undefined ? undefined : Array.isArray(value) ? value : [value]),
  z.array(positiveBigintTextSchema).min(1).max(maxMyAuctionLedgerArrivals),
);

/**
 * 장부 응답에 덧붙일 칸이다. 옛 web이 모르는 key를 받으면 strict parse에서 깨지므로 덧붙임은 보낸 요청에만 싣는다(메모 "응답 key 추가는
 * opt-in query로"). 한 값도 배열로 편다.
 * - `before-opening` 이번 달 아직 개찰하지 않은 내 투찰(`beforeOpening`, #1113). 첫 쪽에만 싣고 쪽 키·다시 읽기 요청에는 싣지 않는다.
 * - `before-pass` 이용권 밖 달 줄의 이용권 전 값(줄의 `beforePass`, 사업장별 장부와 같은 칸, #1150). 지난 공고의 eatbid 값은 이용권과
 *   상관없이 보인다는 12-14 결정을 위한 칸이다. 이용권 안 줄과 개찰 전 줄은 늘 null이다.
 * - `opening-day` 결과 머리 개표판의 하루(`openingDay`, #1143). 같은 첫 쪽 규칙이다.
 * - `replay` 개찰한 줄마다 지금 방식으로 다시 계산한 값(줄의 `replay`, 사업장별 장부와 같은 칸, PDR-0034). 결과 화면 eatbid 추천값 칸이
 *   끝난 공고에 쓴다. 개찰 전 줄에는 싣지 않는다.
 * - `winner-party` 줄의 낙찰 업체에 업체 id를 더한다(기관 장부와 같은 칸, #1242). 화면이 낙찰 업체 이름을 업체 상세로 잇고 순위의 업체와
 *   맞춘다. 묻지 않으면 낙찰 업체는 이름만이다.
 * - `item` 줄에 공고가 적은 품목(`itemLabel`)을 더한다(#1182). 홈이 지난달 하루를 이번 달 홈 줄과 같은 모습으로 보인다.
 * - `collected` 회차 요약 build 뒤에 바로 읽은 수집의 범위(`meta.collected`, ADR 0139).
 */
export const MY_AUCTION_LEDGER_INCLUDES = ["before-opening", "before-pass", "opening-day", "replay", "winner-party", "item", "collected"] as const;
export const myAuctionLedgerIncludeSchema = z.preprocess(
  (value) => (value === undefined ? undefined : Array.isArray(value) ? value : [value]),
  z.array(z.enum(MY_AUCTION_LEDGER_INCLUDES)).min(1).max(MY_AUCTION_LEDGER_INCLUDES.length),
);

/**
 * 장부 조건이다. 달을 보내지 않으면 서버 시계의 이번 KST 달이다. 사업장은 요청 계정의 활성 등록 사업장이어야 하며 하나라도 아니면 403이다.
 * `cursor`와 `ids`는 함께 오지 못한다(400).
 *
 * `day`(장부 읽기만, #1242)는 그 KST 하루의 줄만 낸다 — 홈 `이번 달 낙찰` 펼침에서 지난달 날짜를 고를 때 쓴다. 줄·결과 칩 건수(`summary`)·
 * 개찰 전 줄이 그 하루로 좁혀지고 달 칩은 그대로다. 달을 보내지 않으면 그 날짜의 달이고, 함께 보낸 달과 다르면 400이다. 그날 공고 단위 숫자는
 * 결과 기간 집계의 `daysOfMonth`가 낸다.
 */
export const myAuctionLedgerConditionQuerySchema = z.strictObject({
  month: kstMonthTextSchema.optional(),
  businessId: bidBoardBusinessFilterSchema.optional(),
}).meta({ id: "MyAuctionLedgerConditionQuery" });

type LedgerDayQuery = { month?: string; day?: string };

/** 하루와 달이 함께 오면 같은 달이어야 한다. `YYYY-MM-DD`의 앞 일곱 글자가 그 날짜의 달이다(`kstDateTextSchema`). */
function ledgerDayRule<Query extends LedgerDayQuery>(ctx: z.core.ParsePayload<Query>): void {
  const { month, day } = ctx.value;
  if (month !== undefined && day !== undefined && day.slice(0, 7) !== month) {
    ctx.issues.push({ code: "custom", message: "날짜는 고른 달 안이어야 합니다.", input: ctx.value, path: ["day"] });
  }
}

export const myAuctionLedgerQuerySchema = myAuctionLedgerConditionQuerySchema.safeExtend({
  day: kstDateTextSchema.optional(),
  result: myAuctionLedgerResultSchema.optional(),
  q: bidBoardSearchSchema.optional(),
  cursor: myAuctionLedgerCursorSchema.optional(),
  ids: myAuctionLedgerRereadIdsSchema.optional(),
  include: myAuctionLedgerIncludeSchema.optional(),
}).check(ledgerDayRule).meta({ id: "MyAuctionLedgerQuery" });

/** `sinceBuildId`는 화면이 마지막으로 맞춘 활성 회차 요약 build다(수집 표지의 `visible.roundSummaryBuildId`). */
export const myAuctionLedgerArrivalsQuerySchema = myAuctionLedgerConditionQuerySchema.safeExtend({
  sinceBuildId: positiveBigintTextSchema,
}).meta({ id: "MyAuctionLedgerArrivalsQuery" });

const problems = {
  ...unauthenticatedProblemResponse,
  403: { description: "요청 계정의 사업장이 아닌 `businessId` 또는 계정 초기화 미완료", schema: problemDetailsSchema },
  500: { description: "예상하지 못한 서버 결함", schema: problemDetailsSchema },
  503: { description: "데이터베이스 또는 인증 의존성을 사용할 수 없음", schema: problemDetailsSchema },
} as const;

/**
 * 사업장별 장부(`getBusinessAuctionLedger`)를 사업장마다 부르면 업체 10곳 계정의 요청이 10배가 되고, 한 표로 합치는 정렬·쪽 나눔을 web이
 * 하게 된다. 그래서 계정 단위 읽기를 따로 둔다. 줄 규칙은 같은 장부 규칙이다.
 */
export const myAuctionLedgerV1Operations = {
  getMyAuctionLedger: defineOperation({
    method: "get",
    versioning: { kind: "uri", prefix: "api", version: "1" },
    route: { resource: "me", segments: ["auction-ledger"] },
    operationId: "getMyAuctionLedger",
    implementationOwner: "server",
    summary: "계정의 고른 사업장들이 고른 개찰 달에 넣은 공고를 결과 말과 함께 개찰 늦은 순 100줄씩 내고, 달 칩과 결과 칩 건수를 함께 싣는다.",
    tags: ["내 계정과 조건"],
    pathSchema: z.undefined(),
    querySchema: myAuctionLedgerQuerySchema.default({}),
    bodySchema: z.undefined(),
    successResponses: {
      200: { description: "장부 조회 성공", schema: myAuctionLedgerV1ResponseSchema },
    },
    problemResponses: {
      400: { description: "query가 유효하지 않음, `cursor`와 `ids`를 함께 보냄, 또는 `cursor`의 줄이 장부에 없음", schema: problemDetailsSchema },
      ...problems,
    },
  }),
  listMyAuctionLedgerArrivals: defineOperation({
    method: "get",
    versioning: { kind: "uri", prefix: "api", version: "1" },
    route: { resource: "me", segments: ["auction-ledger", "arrivals"] },
    operationId: "listMyAuctionLedgerArrivals",
    implementationOwner: "server",
    summary: "보낸 회차 요약 build 뒤에 결과(명단 revision·결과 발행)가 바뀐, 고른 달·사업장의 장부 줄 키를 조회한다. 비교할 수 없으면 다시 읽기를 낸다.",
    tags: ["내 계정과 조건"],
    pathSchema: z.undefined(),
    querySchema: myAuctionLedgerArrivalsQuerySchema,
    bodySchema: z.undefined(),
    successResponses: {
      200: { description: "바뀐 줄 조회 성공", schema: myAuctionLedgerArrivalsV1ResponseSchema },
    },
    problemResponses: {
      400: { description: "query가 유효하지 않음", schema: problemDetailsSchema },
      ...problems,
    },
  }),
} as const;

export const myAuctionLedgerV1OperationRegistry = createOperationRegistry([
  myAuctionLedgerV1Operations.getMyAuctionLedger,
  myAuctionLedgerV1Operations.listMyAuctionLedgerArrivals,
] as const);

export type MyAuctionLedgerQuery = z.output<typeof myAuctionLedgerQuerySchema>;
export type MyAuctionLedgerArrivalsQuery = z.output<typeof myAuctionLedgerArrivalsQuerySchema>;
