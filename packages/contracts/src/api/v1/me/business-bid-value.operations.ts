/** @module 책임: 등록 사업장 하나의 eaT 공고 하나 값 operation의 semantic route·query·상태별 schema를 소유한다. */
import { z } from "zod";

import { eatBidNumberTextSchema } from "../../../atoms/eat-bid-number";
import { positiveBigintTextSchema } from "../../../atoms/identifier";
import { problemDetailsSchema, unauthenticatedProblemResponse } from "../../../common/problem-details";
import { createOperationRegistry, defineOperation, pathParameter } from "../../operation";
import { businessBidValueV1ResponseSchema } from "./business-bid-value.response";

const businessBidValuePathSchema = z.strictObject({ businessId: positiveBigintTextSchema });

/**
 * 응답에 더 실을 것이다. 하나만 보낸 옛 확장·web(`include=business-value`)도 그대로 받도록 홑값을 목록으로 펴서 읽는다(선례
 * `bidBoardIncludeSchema`). `business-value`는 값 칸을 넣을 공고와 같은 모양(`valued`)으로(#533), `auction-context`는 공고 머리에 공고명을
 * 더해(#982), `value-models`는 이 사업장의 이번 달 선정과 모델별 값·성적을 더해(ADR 0124) 받는다. `not-received`는 칸을 더하지 않고, 받아야 정해지는
 * 값을 `not-computed` 대신 `not-received`로 받는다(ADR 0147). 이 값을 모르는 옛 server는 400을 내므로 확장은 server가 먼저 배포된 뒤에 보낸다.
 */
export const businessBidValueIncludeSchema = z.preprocess(
  (value) => (value === undefined ? undefined : Array.isArray(value) ? value : [value]),
  z.array(z.enum(["business-value", "auction-context", "value-models", "not-received"])).min(1).max(4),
);

/** eaT 화면에서 읽은 공고번호-차수다. 정체성이 아니라 열린 공고를 찾는 조회 키다(AGENTS 2). */
export const businessBidValueQuerySchema = z.strictObject({
  bidNo: eatBidNumberTextSchema,
  include: businessBidValueIncludeSchema.optional(),
}).meta({ id: "BusinessBidValueQuery" });

/**
 * 브라우저 확장의 사이드 패널이 부른다(ADR 0077·0078). 경로에는 등록 사업장의 우리 숫자 id만 싣는다 — 확장은 eaT에 로그인한 업체의
 * 사업자번호를 등록 목록과 맞춰 id를 고르고, 사업자번호 자체는 이 요청에 싣지 않는다(ADR 0032 §7: 번호는 대조 키일 뿐).
 * 오늘 투찰과 같은 값을 내므로 같은 인가를 받는다 — 세션과 등록 소유, 그리고 공고마다 시장 자리 배정(ADR 0071 결정 9).
 */
export const myBusinessBidValueV1Operations = {
  getMyBusinessBidValue: defineOperation({
    method: "get",
    versioning: { kind: "uri", prefix: "api", version: "1" },
    route: { resource: "me", segments: ["businesses", pathParameter("businessId"), "bid-value"] },
    operationId: "getMyBusinessBidValue",
    implementationOwner: "server",
    summary: "등록 사업장 하나가 eaT 공고번호로 찾은 열린 공고 하나에 넣을 학습 맞춤 값(원 금액과 기초금액 대비 %)을 조회한다."
      + " 학습 맞춤이 그 사업장에 켜지지 않았거나 그 공고를 이 워크스페이스의 시장 자리가 맡지 않았으면 값을 받지 않는 사업장으로,"
      + " 공고를 찾지 못하면 그 상태로 낸다.",
    tags: ["내 계정과 조건"],
    pathSchema: businessBidValuePathSchema,
    querySchema: businessBidValueQuerySchema,
    bodySchema: z.undefined(),
    successResponses: {
      200: { description: "조회 성공. 공고를 못 찾았거나 값을 받지 않는 사업장이면 그 상태를 싣는다", schema: businessBidValueV1ResponseSchema },
    },
    problemResponses: {
      400: { description: "사업장 id나 공고번호 형식이 유효하지 않음", schema: problemDetailsSchema },
      ...unauthenticatedProblemResponse,
      403: { description: "계정 초기화 미완료 또는 남의 워크스페이스 사업장", schema: problemDetailsSchema },
      404: { description: "등록된 사업장을 찾을 수 없음", schema: problemDetailsSchema },
      500: { description: "예상하지 못한 서버 결함", schema: problemDetailsSchema },
      503: { description: "데이터베이스 또는 인증 의존성을 사용할 수 없음", schema: problemDetailsSchema },
    },
  }),
} as const;

export const myBusinessBidValueV1OperationRegistry = createOperationRegistry([
  myBusinessBidValueV1Operations.getMyBusinessBidValue,
] as const);

export type BusinessBidValueQuery = z.infer<typeof businessBidValueQuerySchema>;
