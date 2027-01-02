/** @module 책임: 운영자 업체 장부 operation의 semantic route·입력·상태별 schema를 소유한다(#403). */
import { z } from "zod";

import { kstMonthTextSchema } from "../../../atoms/calendar";
import { positiveBigintTextSchema } from "../../../atoms/identifier";
import { problemDetailsSchema, unauthenticatedProblemResponse } from "../../../common/problem-details";
import { createOperationRegistry, defineOperation, pathParameter } from "../../operation";
import { operatorFirmLedgerV1ResponseSchema } from "./firm-ledger.resource";

/** 창은 개찰 KST 달로 닫는다. 두 달을 모두 포함하고 12달을 넘기면 400이다 — 사장님 장부와 같은 한계다. */
export const operatorFirmLedgerQuerySchema = z.strictObject({
  fromMonth: kstMonthTextSchema,
  throughMonth: kstMonthTextSchema,
  /**
   * `skip`이면 달마다 고르는 계산식 값을 셈하지 않는다. 학습 값이 없는 줄의 eatbid 값은 `not-computed`가 된다. 줄의 넣은 값·낙찰 값·결과만 쓰는
   * 화면이 빨리 읽으려고 쓴다.
   */
  formula: z.literal("skip").optional(),
}).meta({ id: "OperatorFirmLedgerQuery" });

/**
 * 운영자 권한(`app.operator_grant`)이 있어야 한다. 남의 업체 성적을 펼치는 도구라 권한이 없으면 업체가 있는지보다 먼저 403이다.
 * 업체가 이 서비스의 고객인지는 묻지 않는다 — 영업 상대 업체도 본다.
 */
export const operatorFirmLedgerV1Operations = {
  getOperatorFirmLedger: defineOperation({
    method: "get",
    versioning: { kind: "uri", prefix: "api", version: "1" },
    route: { resource: "operator", segments: ["firms", pathParameter("supplierPartyId"), "auction-ledger"] },
    operationId: "getOperatorFirmLedger",
    implementationOwner: "server",
    summary: "eaT 업체 하나가 넣은 개찰 공고를 개찰 달 창으로 모아, 공고마다 하한·낙찰·넣은 값과 그 개찰 달 기준 eatbid 값(학습 값,"
      + " 없으면 계산식 값)을 싣는다.",
    tags: ["운영자 업체 둘러보기"],
    pathSchema: z.strictObject({ supplierPartyId: positiveBigintTextSchema }),
    querySchema: operatorFirmLedgerQuerySchema,
    bodySchema: z.undefined(),
    successResponses: {
      200: { description: "업체 장부 조회 성공", schema: operatorFirmLedgerV1ResponseSchema },
    },
    problemResponses: {
      ...unauthenticatedProblemResponse,
      400: { description: "업체 번호·달 창이 유효하지 않음(시작이 끝보다 늦거나 12달을 넘음)", schema: problemDetailsSchema },
      403: { description: "신뢰하지 않는 Origin 또는 운영자 권한 없음", schema: problemDetailsSchema },
      404: { description: "업체가 없음", schema: problemDetailsSchema },
      500: { description: "예상하지 못한 서버 결함", schema: problemDetailsSchema },
      503: { description: "데이터베이스 또는 인증 의존성을 사용할 수 없음", schema: problemDetailsSchema },
    },
  }),
} as const;

export const operatorFirmLedgerV1OperationRegistry = createOperationRegistry([
  operatorFirmLedgerV1Operations.getOperatorFirmLedger,
] as const);

export type OperatorFirmLedgerQuery = z.output<typeof operatorFirmLedgerQuerySchema>;
