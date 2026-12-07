/** @module 책임: 등록 사업장 하나가 eaT 공고 하나에서 관측한 판정·넣은 금액을 남기는 operation의 semantic route와 상태별 schema를 소유한다. */
import { z } from "zod";

import { positiveBigintTextSchema } from "../../../atoms/identifier";
import { problemDetailsSchema, unauthenticatedProblemResponse } from "../../../common/problem-details";
import { createOperationRegistry, defineOperation, pathParameter } from "../../operation";
import {
  recordBusinessEatObservationCommandSchema,
  recordBusinessEatObservationV1ResponseSchema,
} from "./business-eat-observation.command";

/**
 * 브라우저 확장이 부른다(ADR 0078 결정 7, #272). eaT는 로그인한 업체 세션에만 판정과 넣은 금액을 주므로, 사용자 본인 브라우저에서
 * 읽은 것을 그 사용자의 등록 사업장 관측으로 남긴다. 공개 개찰 명단(`core.bid_submission`)과 같은 사실로 합치지 않는다.
 *
 * 값 조회(`getMyBusinessBidValue`)와 달리 학습 맞춤 스위치·공고 배정을 보지 않는다 — 자기 사업장이 eaT에서 본 것을 남기는 일이라
 * 등록 소유만으로 충분하다. 상태를 바꾸므로 Origin 검사를 받는다(ADR 0032 §9). 확장 origin은 고정 id로 허용 목록에 있다.
 */
export const myBusinessEatObservationV1Operations = {
  recordMyBusinessEatObservation: defineOperation({
    method: "post",
    versioning: { kind: "uri", prefix: "api", version: "1" },
    route: { resource: "me", segments: ["businesses", pathParameter("businessId"), "eat-observations"] },
    operationId: "recordMyBusinessEatObservation",
    implementationOwner: "server",
    summary: "등록 사업장 하나가 eaT 공고 상세에서 본 eaT 판정(넣을 수 있음과 사유)과 eaT가 가진 그 업체의 입찰금액을 관측으로 남긴다."
      + " 같은 내용을 다시 보내면 줄을 늘리지 않고 마지막 관측 시각만 고친다. 열린 공고 가운데 그 번호를 찾지 못하면 남기지 않는다.",
    tags: ["내 계정과 조건"],
    pathSchema: z.strictObject({ businessId: positiveBigintTextSchema }),
    querySchema: z.undefined(),
    bodySchema: recordBusinessEatObservationCommandSchema,
    successResponses: {
      200: { description: "관측을 남겼거나 공고를 찾지 못해 남기지 않음", schema: recordBusinessEatObservationV1ResponseSchema },
    },
    problemResponses: {
      400: { description: "사업장 id, 공고번호, 판정 또는 금액 형식이 유효하지 않음", schema: problemDetailsSchema },
      ...unauthenticatedProblemResponse,
      403: { description: "신뢰하지 않는 Origin, 계정 초기화 미완료 또는 남의 워크스페이스 사업장", schema: problemDetailsSchema },
      404: { description: "등록된 사업장을 찾을 수 없음", schema: problemDetailsSchema },
      500: { description: "예상하지 못한 서버 결함", schema: problemDetailsSchema },
      503: { description: "데이터베이스 또는 인증 의존성을 사용할 수 없음", schema: problemDetailsSchema },
    },
  }),
} as const;

export const myBusinessEatObservationV1OperationRegistry = createOperationRegistry([
  myBusinessEatObservationV1Operations.recordMyBusinessEatObservation,
] as const);
