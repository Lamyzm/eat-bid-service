/** @module 책임: 전국 낙찰 옅은 점 operation(`listNationalAwardPoints`)의 semantic route·query·상태별 schema를 소유한다. */
import { z } from "zod";

import { positiveBigintTextSchema } from "../../../../atoms/identifier";
import { problemDetailsSchema, unauthenticatedProblemResponse } from "../../../../common/problem-details";
import { AUCTION_ITEM_ATOMS, auctionItemAtomSchema } from "../../../../values/auction-item";
import { createOperationRegistry, defineOperation } from "../../../operation";
import { awardPointPeriodSchema } from "./award-points.response";
import { nationalAwardPointsV1ResponseSchema } from "./national-award-points.response";

/** 한 번에 거는 참가제한지역 수의 상한이다. 시도 하나를 펼친 지역 수(가장 많은 경기도가 수십 개)를 넉넉히 덮는다. */
export const maxNationalAwardPointAreas = 300;

/** query string은 값 하나와 여럿을 구분하지 못하므로 파싱 직전에 한 번만 배열로 편다(분석 `items`와 같은 꼴). */
const repeated = <Schema extends z.ZodType>(schema: Schema, max: number) => z.preprocess(
  (value) => (value === undefined ? undefined : Array.isArray(value) ? value : [value]),
  z.array(schema).min(1).max(max),
);

/**
 * 거름이다. 아무것도 보내지 않으면 전국·모든 품목이다.
 *
 * - `area`: eaT 참가제한지역 code value 숫자 id들. 시도는 화면이 그 시도의 지역들로 펼쳐 보낸다 — 시도와 참가제한지역은 다른 체계라
 *   서버가 이름이나 접두사로 잇지 않는다(AGENTS 6).
 * - `items`·`itemUnrestricted`: 품목 원자와 "품목 제한 없음" 공고다. `include`는 고른 원자와 함께, `only`는 제한 없음 공고만이다.
 * - `include=monthly`: 품목별 달별 가운데를 함께 싣는다(크게 보기에서만 쓰므로 opt-in).
 */
export const nationalAwardPointsQuerySchema = z.strictObject({
  period: awardPointPeriodSchema.default("12m"),
  area: repeated(positiveBigintTextSchema, maxNationalAwardPointAreas).optional(),
  items: repeated(auctionItemAtomSchema, AUCTION_ITEM_ATOMS.length).optional(),
  itemUnrestricted: z.enum(["include", "only"]).optional(),
  include: repeated(z.enum(["monthly"]), 1).optional(),
}).check((context) => {
  // 제한 없음만 고르면서 원자를 함께 보내면 뜻이 둘이다. 원자와 함께면 `include`다.
  if (context.value.itemUnrestricted === "only" && context.value.items !== undefined) {
    context.issues.push({ code: "custom", input: context.value, path: ["itemUnrestricted"], message: "only는 items와 함께 쓰지 않습니다" });
  }
}).meta({ id: "NationalAwardPointsQuery" });

/**
 * 학교 상세 공고별 점 그림과 크게 보기의 날짜 축 그림이 전국 낙찰을 옅은 점으로 깐다(#998). 공개 낙찰 사실이라 계정 몫이 없고 로그인만
 * 묻는다. 고객 배정·eatbid 값은 싣지 않는다.
 */
export const nationalAwardPointsV1Operations = {
  listNationalAwardPoints: defineOperation({
    method: "get",
    versioning: { kind: "uri", prefix: "api", version: "1" },
    route: { resource: "analysis", segments: ["award-points"] },
    operationId: "listNationalAwardPoints",
    implementationOwner: "server",
    summary: "고른 기간(12달·6달)에 전국 또는 고른 참가제한지역에서 낙찰된 공고마다 개찰 시각·하한선 위 %p를 점으로 내되 상한을 넘으면 고르게 뽑고,"
      + " 품목 칸마다의 건수와 (원하면) 품목별 달별 가운데를 함께 싣는다.",
    tags: ["공고와 분석"],
    pathSchema: z.strictObject({}),
    querySchema: nationalAwardPointsQuerySchema.default({ period: "12m" }),
    bodySchema: z.undefined(),
    successResponses: {
      200: { description: "조회 성공. 활성 build가 없거나 낙찰 공고가 없으면 빈 점이며 meta가 기준 build를 말한다", schema: nationalAwardPointsV1ResponseSchema },
    },
    problemResponses: {
      400: { description: "query가 유효하지 않음", schema: problemDetailsSchema },
      ...unauthenticatedProblemResponse,
      500: { description: "예상하지 못한 서버 결함", schema: problemDetailsSchema },
      503: { description: "데이터베이스를 사용할 수 없음", schema: problemDetailsSchema },
    },
  }),
} as const;

export const nationalAwardPointsV1OperationRegistry = createOperationRegistry([
  nationalAwardPointsV1Operations.listNationalAwardPoints,
] as const);

export type NationalAwardPointsQuery = z.output<typeof nationalAwardPointsQuerySchema>;
