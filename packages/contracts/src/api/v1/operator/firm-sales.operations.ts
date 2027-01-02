/**
 * @module 책임: v1 업체 한 곳 운영 판(읽기, `영업 안 함` 켜기·끄기, 운영자가 적는 업체 전화번호 적기·비우기) operation의 semantic route와
 * 상태별 schema를 소유한다(ADR 0094 결정 2·3, admin-ia spec §2, #712).
 */
import { z } from "zod";

import { positiveBigintTextSchema } from "../../../atoms/identifier";
import { problemDetailsSchema, unauthenticatedProblemResponse } from "../../../common/problem-details";
import { createOperationRegistry, defineOperation, pathParameter } from "../../operation";
import {
  operatorFirmPhoneSeenQuerySchema,
  operatorFirmSchema,
  setOperatorFirmDeclineCommandSchema,
  setOperatorFirmPhoneCommandSchema,
} from "./firm-sales.resource";

const firmPathSchema = z.strictObject({ supplierPartyId: positiveBigintTextSchema });

/** 운영자 권한(`app.operator_grant`)이 있어야 한다. 권한의 권위는 서버 `OperatorGuard`다(ADR 0089 결정 9). */
const operatorProblems = {
  ...unauthenticatedProblemResponse,
  403: { description: "신뢰하지 않는 Origin 또는 운영자 권한 없음", schema: problemDetailsSchema },
  404: { description: "업체가 없음", schema: problemDetailsSchema },
  500: { description: "예상하지 못한 서버 결함", schema: problemDetailsSchema },
  503: { description: "데이터베이스 또는 인증 의존성을 사용할 수 없음", schema: problemDetailsSchema },
} as const;

const versioning = { kind: "uri", prefix: "api", version: "1" } as const;
const tags = ["운영자 업체 영업"];
// 쓰기 응답도 판 전체다. 화면이 바뀐 이력과 지금 값을 한 응답으로 다시 그린다.
const firmResponse = { 200: { description: "업체 한 곳 운영 판", schema: operatorFirmSchema } } as const;

export const operatorFirmSalesV1Operations = {
  getOperatorFirm: defineOperation({
    method: "get",
    versioning,
    route: { resource: "operator", segments: ["firms", pathParameter("supplierPartyId")] },
    operationId: "getOperatorFirm",
    implementationOwner: "server",
    summary: "업체 하나의 운영 판(우리 고객, 영업 안 함과 이력, 운영자가 적은 전화번호, 업체 점검 사유)을 조회한다.",
    tags,
    pathSchema: firmPathSchema,
    querySchema: z.undefined(),
    bodySchema: z.undefined(),
    successResponses: firmResponse,
    problemResponses: { ...operatorProblems, 400: { description: "경로 형식 오류", schema: problemDetailsSchema } },
  }),
  setOperatorFirmDecline: defineOperation({
    method: "put",
    versioning,
    route: { resource: "operator", segments: ["firms", pathParameter("supplierPartyId"), "decline"] },
    operationId: "setOperatorFirmDecline",
    implementationOwner: "server",
    summary: "업체의 영업 안 함을 켜거나 끈다. 켤 때 사유가 필요하고, 켜면 같은 거래로 그 업체의 다시 연락할 날을 비운다."
      + " 지금 값과 같으면 줄을 남기지 않는다.",
    tags,
    pathSchema: firmPathSchema,
    querySchema: z.undefined(),
    bodySchema: setOperatorFirmDeclineCommandSchema,
    successResponses: firmResponse,
    problemResponses: { ...operatorProblems, 400: { description: "경로·본문 형식 오류 또는 켜는데 사유 없음", schema: problemDetailsSchema } },
  }),
  setOperatorFirmPhone: defineOperation({
    method: "put",
    versioning,
    route: { resource: "operator", segments: ["firms", pathParameter("supplierPartyId"), "phone"] },
    operationId: "setOperatorFirmPhone",
    implementationOwner: "server",
    summary: "운영자가 찾은 업체 전화번호를 적는다. 현재값만 두고 이력은 남기지 않는다. 화면에 보이던 번호가 그사이 바뀌었으면 저장하지 않고 지금 판을 돌려준다.",
    tags,
    pathSchema: firmPathSchema,
    querySchema: operatorFirmPhoneSeenQuerySchema.default({}),
    bodySchema: setOperatorFirmPhoneCommandSchema,
    successResponses: firmResponse,
    problemResponses: { ...operatorProblems, 400: { description: "경로·본문 형식 오류", schema: problemDetailsSchema } },
  }),
  clearOperatorFirmPhone: defineOperation({
    method: "delete",
    versioning,
    route: { resource: "operator", segments: ["firms", pathParameter("supplierPartyId"), "phone"] },
    operationId: "clearOperatorFirmPhone",
    implementationOwner: "server",
    summary: "운영자가 적은 업체 전화번호를 비운다(줄을 지운다). 화면에 보이던 번호가 그사이 바뀌었으면 지우지 않고 지금 판을 돌려준다.",
    tags,
    pathSchema: firmPathSchema,
    querySchema: operatorFirmPhoneSeenQuerySchema.default({}),
    bodySchema: z.undefined(),
    successResponses: firmResponse,
    problemResponses: { ...operatorProblems, 400: { description: "경로 형식 오류", schema: problemDetailsSchema } },
  }),
} as const;

export const operatorFirmSalesV1OperationRegistry = createOperationRegistry([
  operatorFirmSalesV1Operations.getOperatorFirm,
  operatorFirmSalesV1Operations.setOperatorFirmDecline,
  operatorFirmSalesV1Operations.setOperatorFirmPhone,
  operatorFirmSalesV1Operations.clearOperatorFirmPhone,
] as const);

export type OperatorFirmV1Response = z.infer<typeof operatorFirmSchema>;
