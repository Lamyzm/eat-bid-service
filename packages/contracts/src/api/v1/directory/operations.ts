/** @module 책임: v1 머리 검색(`searchDirectory`)의 semantic route·입력·상태별 공개 schema 계약을 소유한다(#321, PDR-0028). */
import { z } from "zod";

import { problemDetailsSchema, unauthenticatedProblemResponse } from "../../../common/problem-details";
import { createOperationRegistry, defineOperation } from "../../operation";
import { searchDirectoryQuerySchema } from "./directory.resource";
import { searchDirectoryV1ResponseSchema } from "./search-directory.response";

export const directoryV1Operations = {
  /**
   * 학교·지역·공고번호를 한 연산으로 찾는다. 종류마다 operation을 나누면 팔레트가 글자마다 세 번 부르고, 세 응답의 기준 시각이
   * 갈린다. 업체 검색(#554의 `/firms?q=`)도 이 연산의 종류 하나로 합친다(PDR-0028 결정 1).
   */
  searchDirectory: defineOperation({
    method: "get",
    versioning: { kind: "uri", prefix: "api", version: "1" },
    route: { resource: "directory", segments: [] },
    operationId: "searchDirectory",
    implementationOwner: "server",
    summary: "학교 이름 일부, 참가제한지역 이름, eaT 공고번호로 찾는다."
      + " 종류를 고르지 않으면 묶음마다 세 줄, 고르면 그 종류만 더 많이 낸다. 공고명 낱말로는 찾지 않는다.",
    tags: ["찾기"],
    pathSchema: z.undefined(),
    querySchema: searchDirectoryQuerySchema,
    bodySchema: z.undefined(),
    successResponses: {
      200: { description: "검색 성공", schema: searchDirectoryV1ResponseSchema },
    },
    problemResponses: {
      ...unauthenticatedProblemResponse,
      400: { description: "검색어가 유효하지 않음", schema: problemDetailsSchema },
      500: { description: "예상하지 못한 서버 결함", schema: problemDetailsSchema },
      503: { description: "데이터베이스를 사용할 수 없음", schema: problemDetailsSchema },
    },
  }),
} as const;

export const directoryV1OperationRegistry = createOperationRegistry([
  directoryV1Operations.searchDirectory,
] as const);
