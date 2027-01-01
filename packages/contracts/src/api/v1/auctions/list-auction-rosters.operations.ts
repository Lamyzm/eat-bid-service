/**
 * @module 책임: 여러 공고의 명단(`listAuctionRosters`) operation의 semantic route·query·상태별 schema를 소유한다(#1245).
 */
import { z } from "zod";

import { positiveBigintTextSchema } from "../../../atoms/identifier";
import { problemDetailsSchema, unauthenticatedProblemResponse } from "../../../common/problem-details";
import { repeated } from "../../../common/repeated-query";
import { createOperationRegistry, defineOperation } from "../../operation";
import { auctionRostersV1ResponseSchema, maxAuctionRosterIds } from "./list-auction-rosters.response";

/** 물을 공고 id다. query string은 값 하나와 여럿을 구분하지 못해 배열로 편다. */
export const auctionRosterIdsSchema = z.preprocess(
  (value) => (value === undefined ? undefined : Array.isArray(value) ? value : [value]),
  z.array(positiveBigintTextSchema).min(1).max(maxAuctionRosterIds),
);

export const AUCTION_ROSTERS_INCLUDES = ["below-floor"] as const;

/** `include=below-floor`: 명단 줄마다 하한에 못 미쳤는지(`belowFloor`)를 더한다. 보내지 않으면 옛 응답 그대로다. */
export const auctionRostersQuerySchema = z.strictObject({
  ids: auctionRosterIdsSchema,
  include: repeated(z.enum(AUCTION_ROSTERS_INCLUDES), AUCTION_ROSTERS_INCLUDES.length).optional(),
}).meta({ id: "AuctionRostersQuery" });

/**
 * 공고 하나씩 묻는 `getAuctionRoster`를 공고 수만큼 부르지 않게 한 번에 읽는다. 자원 이름을 `auctions` 아래(`auctions/rosters`)에 두지 않는 까닭은
 * `auctions/{auctionId}`와 길이 겹쳐서다 — `rosters`가 공고 id로 읽히면 400이 난다. 로그인만 묻는 공개 사실이다(ADR 0032 §5).
 */
export const auctionRostersV1Operations = {
  listAuctionRosters: defineOperation({
    method: "get",
    versioning: { kind: "uri", prefix: "api", version: "1" },
    route: { resource: "auction-rosters", segments: [] },
    operationId: "listAuctionRosters",
    implementationOwner: "server",
    summary: "고른 공고(최대 48건)마다 명단 줄의 업체·넣은 금액·기초금액 대비 %·원천 등수를 한 번에 조회한다. 개찰 + 20분 전이면 줄을 싣지 않는다.",
    tags: ["공고와 분석"],
    pathSchema: z.undefined(),
    querySchema: auctionRostersQuerySchema,
    bodySchema: z.undefined(),
    successResponses: {
      200: { description: "조회 성공. 공고마다 명단·대기·없음 가운데 하나다", schema: auctionRostersV1ResponseSchema },
    },
    problemResponses: {
      400: { description: "query가 유효하지 않음(공고 id 없음·48건 넘음)", schema: problemDetailsSchema },
      ...unauthenticatedProblemResponse,
      500: { description: "예상하지 못한 서버 결함", schema: problemDetailsSchema },
      503: { description: "데이터베이스를 사용할 수 없음", schema: problemDetailsSchema },
    },
  }),
} as const;

export const auctionRostersV1OperationRegistry = createOperationRegistry([
  auctionRostersV1Operations.listAuctionRosters,
] as const);

export type AuctionRostersQuery = z.output<typeof auctionRostersQuerySchema>;
