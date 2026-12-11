/**
 * @module 책임: v1 함께 넣은 고객 operation(고객 화면 사업장 판·업체 한 곳 판·함께 넣은 공고 목록)의 semantic route와 상태별 schema를
 * 소유한다(ADR 0094 결정 5, admin-ia spec §2, #707·#712).
 */
import { z } from "zod";

import { positiveBigintTextSchema } from "../../../atoms/identifier";
import { problemDetailsSchema, unauthenticatedProblemResponse } from "../../../common/problem-details";
import { createOperationRegistry, defineOperation, pathParameter } from "../../operation";
import {
  operatorCustomerSharedCustomersSchema,
  operatorFirmSharedCustomersSchema,
  operatorSharedAttemptsQuerySchema,
  operatorSharedAttemptsSchema,
} from "./shared-customer.resource";

/** 운영자 권한(`app.operator_grant`)이 있어야 한다. 권한의 권위는 서버 `OperatorGuard`다(ADR 0089 결정 9). */
const operatorProblems = {
  ...unauthenticatedProblemResponse,
  403: { description: "운영자 권한 없음", schema: problemDetailsSchema },
  500: { description: "예상하지 못한 서버 결함", schema: problemDetailsSchema },
  503: { description: "데이터베이스 또는 인증 의존성을 사용할 수 없음", schema: problemDetailsSchema },
} as const;

const versioning = { kind: "uri", prefix: "api", version: "1" } as const;
const tags = ["운영자 함께 넣은 고객"];

export const operatorSharedCustomerV1Operations = {
  listOperatorCustomerSharedCustomers: defineOperation({
    method: "get",
    versioning,
    route: { resource: "operator", segments: ["customers", pathParameter("workspaceId"), "shared-customers"] },
    operationId: "listOperatorCustomerSharedCustomers",
    implementationOwner: "server",
    summary: "고객 한 명의 살아 있는 사업장마다 지난 12개 달 같은 공고에 함께 넣은 다른 고객의 사업장과 양쪽 비율을 조회한다.",
    tags,
    pathSchema: z.strictObject({ workspaceId: positiveBigintTextSchema }),
    querySchema: z.undefined(),
    bodySchema: z.undefined(),
    successResponses: { 200: { description: "사업장마다 함께 넣은 고객", schema: operatorCustomerSharedCustomersSchema } },
    problemResponses: {
      ...operatorProblems,
      400: { description: "경로 형식 오류", schema: problemDetailsSchema },
      404: { description: "고객이 없음", schema: problemDetailsSchema },
    },
  }),
  listOperatorSharedAttempts: defineOperation({
    method: "get",
    versioning,
    route: {
      resource: "operator",
      segments: ["customers", pathParameter("workspaceId"), "businesses", pathParameter("businessId"), "shared-attempts"],
    },
    operationId: "listOperatorSharedAttempts",
    implementationOwner: "server",
    summary: "대상 사업장과 상대 고객이 지난 12개 달 함께 넣은 공고(개찰일·기관)를 최근 순으로 조회한다.",
    tags,
    pathSchema: z.strictObject({ workspaceId: positiveBigintTextSchema, businessId: positiveBigintTextSchema }),
    querySchema: operatorSharedAttemptsQuerySchema,
    bodySchema: z.undefined(),
    successResponses: { 200: { description: "함께 넣은 공고", schema: operatorSharedAttemptsSchema } },
    problemResponses: {
      ...operatorProblems,
      400: { description: "경로·조건 형식 오류 또는 상대가 대상 고객 자신", schema: problemDetailsSchema },
      404: { description: "고객이나 그 고객의 살아 있는 사업장이 없음", schema: problemDetailsSchema },
    },
  }),
  listOperatorFirmSharedCustomers: defineOperation({
    method: "get",
    versioning,
    route: { resource: "operator", segments: ["firms", pathParameter("supplierPartyId"), "shared-customers"] },
    operationId: "listOperatorFirmSharedCustomers",
    implementationOwner: "server",
    summary: "업체 하나가 지난 12개 달 투찰한 공고에 함께 넣은 우리 고객의 사업장과 양쪽 비율을 조회한다. 그 업체의 우리 고객은 빠진다.",
    tags,
    pathSchema: z.strictObject({ supplierPartyId: positiveBigintTextSchema }),
    querySchema: z.undefined(),
    bodySchema: z.undefined(),
    successResponses: { 200: { description: "업체와 함께 넣은 고객", schema: operatorFirmSharedCustomersSchema } },
    problemResponses: {
      ...operatorProblems,
      400: { description: "경로 형식 오류", schema: problemDetailsSchema },
      404: { description: "업체가 없음", schema: problemDetailsSchema },
    },
  }),
  listOperatorFirmSharedAttempts: defineOperation({
    method: "get",
    versioning,
    route: { resource: "operator", segments: ["firms", pathParameter("supplierPartyId"), "shared-attempts"] },
    operationId: "listOperatorFirmSharedAttempts",
    implementationOwner: "server",
    summary: "업체 하나와 상대 고객이 지난 12개 달 함께 넣은 공고(개찰일·기관)를 최근 순으로 조회한다.",
    tags,
    pathSchema: z.strictObject({ supplierPartyId: positiveBigintTextSchema }),
    querySchema: operatorSharedAttemptsQuerySchema,
    bodySchema: z.undefined(),
    successResponses: { 200: { description: "함께 넣은 공고", schema: operatorSharedAttemptsSchema } },
    problemResponses: {
      ...operatorProblems,
      400: { description: "경로·조건 형식 오류", schema: problemDetailsSchema },
      404: { description: "업체가 없거나 상대가 세는 고객이 아니거나 그 업체의 우리 고객", schema: problemDetailsSchema },
    },
  }),
} as const;

export const operatorSharedCustomerV1OperationRegistry = createOperationRegistry([
  operatorSharedCustomerV1Operations.listOperatorCustomerSharedCustomers,
  operatorSharedCustomerV1Operations.listOperatorSharedAttempts,
  operatorSharedCustomerV1Operations.listOperatorFirmSharedCustomers,
  operatorSharedCustomerV1Operations.listOperatorFirmSharedAttempts,
] as const);

export type OperatorCustomerSharedCustomersV1Response = z.infer<typeof operatorCustomerSharedCustomersSchema>;
export type OperatorFirmSharedCustomersV1Response = z.infer<typeof operatorFirmSharedCustomersSchema>;
export type OperatorSharedAttemptsV1Response = z.infer<typeof operatorSharedAttemptsSchema>;
