/** @module 책임: v1 운영자가 정정 요청으로 업체 이름을 닫고 되돌리는 operation의 semantic route와 상태별 schema를 소유한다(ADR 0099 결정 7, #681). */
import { z } from "zod";

import { positiveBigintTextSchema } from "../../../atoms/identifier";
import { problemDetailsSchema, unauthenticatedProblemResponse } from "../../../common/problem-details";
import { createOperationRegistry, defineOperation, pathParameter } from "../../operation";

/** 사유는 처리 기록에 남는 운영자의 말이다. 등록증 사본 내용(대표자·주소)을 옮겨 적는 칸이 아니다. */
const closureReasonSchema = z.string().trim().min(1).max(500);

/**
 * 닫기는 본인 확인을 거친 요청만 받는다. 지금 받는 확인은 사업자등록증의 번호가 그 업체의 eaT 사업자번호와 같은지 운영자가 본 것
 * 하나다. 사본 자체는 받지 않는다 — 보관하지 않기 때문이다(firm-lookup.md §5.5). 되돌리기는 운영자 정정이라 확인 방법이 없다.
 */
export const operatorFirmNameClosureBodySchema = z.discriminatedUnion("state", [
  z.strictObject({
    state: z.literal("closed"),
    verification: z.literal("business-registration-number"),
    reason: closureReasonSchema,
  }),
  z.strictObject({
    state: z.literal("reopened"),
    reason: closureReasonSchema,
  }),
]).meta({ id: "OperatorFirmNameClosureBody" });

/** 처리 뒤의 지금 상태다. `changed`가 false면 이미 그 상태라 기록을 더하지 않았다(같은 요청을 두 번 보내도 기록은 한 번). */
const operatorFirmNameClosureV1ResponseSchema = z.strictObject({
  supplierPartyId: positiveBigintTextSchema,
  closed: z.boolean(),
  changed: z.boolean(),
}).meta({ id: "OperatorFirmNameClosureV1Response" });

const firmPathSchema = z.strictObject({ supplierPartyId: positiveBigintTextSchema });

export const operatorFirmNameClosureV1Operations = {
  setOperatorFirmNameClosure: defineOperation({
    method: "put",
    versioning: { kind: "uri", prefix: "api", version: "1" },
    route: { resource: "operator", segments: ["firms", pathParameter("supplierPartyId"), "name-closure"] },
    operationId: "setOperatorFirmNameClosure",
    implementationOwner: "server",
    summary: "정정 요청을 처리해 업체 이름을 고객 응답에서 내리거나(closed) 다시 보이게(reopened) 한다."
      + " 기록은 덧붙이기만 하고 core의 사실은 지우지 않는다.",
    tags: ["운영자 업체 둘러보기"],
    pathSchema: firmPathSchema,
    querySchema: z.undefined(),
    bodySchema: operatorFirmNameClosureBodySchema,
    successResponses: {
      200: { description: "처리 뒤의 이름 닫힘 상태", schema: operatorFirmNameClosureV1ResponseSchema },
    },
    problemResponses: {
      ...unauthenticatedProblemResponse,
      400: { description: "업체 번호나 본문 형식 오류", schema: problemDetailsSchema },
      403: { description: "신뢰하지 않는 Origin 또는 운영자 권한 없음", schema: problemDetailsSchema },
      404: { description: "업체가 없음", schema: problemDetailsSchema },
      500: { description: "예상하지 못한 서버 결함", schema: problemDetailsSchema },
      503: { description: "데이터베이스 또는 인증 의존성을 사용할 수 없음", schema: problemDetailsSchema },
    },
  }),
} as const;

export const operatorFirmNameClosureV1OperationRegistry = createOperationRegistry([
  operatorFirmNameClosureV1Operations.setOperatorFirmNameClosure,
] as const);

export type OperatorFirmNameClosureBody = z.infer<typeof operatorFirmNameClosureBodySchema>;
export type OperatorFirmNameClosureV1Response = z.infer<typeof operatorFirmNameClosureV1ResponseSchema>;
