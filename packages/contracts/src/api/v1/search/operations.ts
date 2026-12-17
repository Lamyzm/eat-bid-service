/**
 * @module 책임: 머리 찾기 칸 operation(`search`)의 semantic route·입력·상태별 schema를 소유한다(#938).
 */
import { z } from "zod";

import { problemDetailsSchema, unauthenticatedProblemResponse } from "../../../common/problem-details";
import { createOperationRegistry, defineOperation } from "../../operation";
import { headSearchQuerySchema, headSearchV1ResponseSchema } from "./search.response";

/**
 * 모든 화면 위 찾기 칸이 부른다. eaT가 공개한 지역 코드·구매기관·공고번호만 찾으므로 학교 상세와 같이 로그인만 묻는다(06 §6.2). 업체 묶음
 * (`include=firms`, #1005)을 청하면 그때만 계정과 이용권을 묻는다. 누가 우리 고객인지는 어느 묶음에도 싣지 않는다.
 */
export const searchV1Operations = {
  search: defineOperation({
    method: "get",
    versioning: { kind: "uri", prefix: "api", version: "1" },
    route: { resource: "search", segments: [] },
    operationId: "search",
    implementationOwner: "server",
    summary: "검색어(두 글자부터)로 참가제한지역·학교(구매기관) 이름과 열린 공고의 공고번호를 찾아 묶음마다 다섯 줄까지 숫자 id와 함께 낸다. `include=firms`면 업체 묶음 다섯 줄과 전체 수를 더한다.",
    tags: ["공고와 분석"],
    pathSchema: z.undefined(),
    querySchema: headSearchQuerySchema,
    bodySchema: z.undefined(),
    successResponses: {
      200: { description: "조회 성공. 맞는 것이 없으면 묶음이 비어 있다", schema: headSearchV1ResponseSchema },
    },
    problemResponses: {
      400: { description: "검색어가 유효하지 않음", schema: problemDetailsSchema },
      ...unauthenticatedProblemResponse,
      403: { description: "업체 묶음(`include=firms`)을 청했는데 계정 초기화 미완료", schema: problemDetailsSchema },
      500: { description: "예상하지 못한 서버 결함", schema: problemDetailsSchema },
      503: { description: "데이터베이스를 사용할 수 없음", schema: problemDetailsSchema },
    },
  }),
} as const;

export const searchV1OperationRegistry = createOperationRegistry([searchV1Operations.search] as const);
