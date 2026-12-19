/** @module 책임: 공고 지도 칸 지도 operation(`getAreaTileMap`)의 semantic route·상태별 schema를 소유한다. */
import { z } from "zod";

import { problemDetailsSchema, unauthenticatedProblemResponse } from "../../../../common/problem-details";
import { createOperationRegistry, defineOperation } from "../../../operation";
import { areaTileMapV1ResponseSchema } from "./area-tile-map.response";

/**
 * 공고 지도 화면(PDR-0033)이 칸 배치와 지난 30일 낙찰 숫자를 한 번에 읽는다. 심화 분석 전국(`getNationalAreas`)과 기간 꼴이 달라(12달·6달
 * 대 30일) 그 응답에 칸을 더하지 않고 따로 둔다. 공개 사실이라 계정과 무관하게 같은 답이고 로그인만 묻는다(ADR 0028·0113).
 */
export const areaTileMapV1Operations = {
  getAreaTileMap: defineOperation({
    method: "get",
    versioning: { kind: "uri", prefix: "api", version: "1" },
    route: { resource: "analysis", segments: ["area-tiles"] },
    operationId: "getAreaTileMap",
    implementationOwner: "server",
    summary: "검토된 칸 배치(전국 시도 칸, 시도마다 시군구 칸)와 칸마다 지난 30일 낙찰 공고 수·보통 참여·낙찰 값 가운데를 조회한다.",
    tags: ["공고와 분석"],
    pathSchema: z.undefined(),
    querySchema: z.undefined(),
    bodySchema: z.undefined(),
    successResponses: {
      200: { description: "조회 성공. 활성 build가 없으면 숫자가 0·`too-few`이고 기간과 meta 계보가 null이다", schema: areaTileMapV1ResponseSchema },
    },
    problemResponses: {
      ...unauthenticatedProblemResponse,
      500: { description: "예상하지 못한 서버 결함", schema: problemDetailsSchema },
      503: { description: "데이터베이스를 사용할 수 없음", schema: problemDetailsSchema },
    },
  }),
} as const;

export const areaTileMapV1OperationRegistry = createOperationRegistry([areaTileMapV1Operations.getAreaTileMap] as const);
