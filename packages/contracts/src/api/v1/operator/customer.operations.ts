/**
 * @module 책임: v1 운영자 고객 목록·고객 한 명·고객 이름 바꾸기·사업장 빼기·고객이 남긴 연락받을 번호·계정 변경 기록·새 고객에서 빼기 operation의
 * semantic route와 상태별 schema를 소유한다(#384·#473·#682·#689).
 */
import { z } from "zod";

import { nonNegativeCountSchema } from "../../../atoms/count";
import { positiveBigintTextSchema } from "../../../atoms/identifier";
import { instantTextSchema } from "../../../atoms/instant";
import { phoneNumberTextSchema } from "../../../atoms/phone-number";
import { problemDetailsSchema, unauthenticatedProblemResponse } from "../../../common/problem-details";
import { createOperationRegistry, defineOperation, pathParameter } from "../../operation";
import {
  maxOperatorCustomerMembers,
  operatorCustomerBusinessSchema,
  operatorCustomerListQuerySchema,
  operatorCustomerMemberSchema,
  operatorCustomerNameSchema,
  operatorCustomerPageSize,
  operatorCustomerPassSummarySchema,
  operatorCustomerListCountsSchema,
  operatorCustomerSummarySchema,
  renameOperatorCustomerCommandSchema,
} from "./customer.resource";
import { maxOperatorCustomerChanges, operatorCustomerChangeSchema, operatorNewCustomerSchema } from "./customer-change.resource";

/** 거른 고객의 한 쪽과 전체 수다. 수는 쪽과 무관하게 거르기를 만족하는 고객 수다(AGENTS 7). */
const operatorCustomerListV1ResponseSchema = z.strictObject({
  items: z.array(operatorCustomerSummarySchema).max(operatorCustomerPageSize),
  total: nonNegativeCountSchema,
  page: z.number().int().min(1),
  pageSize: z.literal(operatorCustomerPageSize),
  counts: operatorCustomerListCountsSchema,
  asOf: instantTextSchema,
}).meta({ id: "OperatorCustomerListV1Response" });

/** 고객 한 명이다. 이용권 줄과 변경 기록은 이용권 조회(`getOperatorAccountPass`)가 소유한다 — 같은 줄을 두 응답이 따로 만들지 않는다. */
const operatorCustomerV1ResponseSchema = z.strictObject({
  workspaceId: positiveBigintTextSchema,
  name: operatorCustomerNameSchema,
  // 운영자가 넣은 이름 그대로다. 이름 고치기 칸의 처음 값이다.
  operatorName: z.string().nullable(),
  createdAt: instantTextSchema,
  members: z.array(operatorCustomerMemberSchema).max(maxOperatorCustomerMembers),
  businesses: z.array(operatorCustomerBusinessSchema).max(100),
  pass: operatorCustomerPassSummarySchema,
  asOf: instantTextSchema,
}).meta({ id: "OperatorCustomerV1Response" });

/** 같은 번호를 등록한 고객의 이름을 함께 묻는다. 옛 서버는 이 query를 읽지 않고 무시한다. */
const operatorCustomerQuerySchema = z.strictObject({
  include: z.literal("same-number-customers").optional(),
}).meta({ id: "OperatorCustomerQuery" });

/** 고객 한 명의 계정 쪽 변경 기록(최근 순)과 새 고객 판정의 지금 값이다. 이용권 기록은 `getOperatorAccountPass`가 싣는다. */
const operatorCustomerChangesV1ResponseSchema = z.strictObject({
  newCustomer: operatorNewCustomerSchema,
  items: z.array(operatorCustomerChangeSchema).max(maxOperatorCustomerChanges),
  asOf: instantTextSchema,
}).meta({ id: "OperatorCustomerChangesV1Response" });
/**
 * 고객이 `내 계정`에 남긴 연락받을 번호다. 운영자가 자리 확인 결과·입금 안내·이용권 발급을 전화로 알리는 데 쓴다(PDR-0017 결정 5·9).
 * 고객 한 명 응답에 키를 더하지 않고 따로 둔다 — strict 응답에 키를 더하면 배포 사이의 옛 화면이 새 응답을 거절한다.
 */
const operatorCustomerContactPhoneV1ResponseSchema = z.strictObject({
  phoneNumber: phoneNumberTextSchema.nullable(),
  // 그 번호로 전화해 찾을 사람의 이름이다. `include=contact-name`으로 요청했을 때만 싣는다 — 배포 사이의 옛 화면은 이 key를 모르는
  // strict schema로 읽는다. 이름을 받기 전에 만든 계정과 번호를 지운 계정은 null이다(ADR 0144).
  contactName: z.string().min(1).nullable().optional(),
}).meta({ id: "OperatorCustomerContactPhoneV1Response" });

/** 옛 서버는 이 query를 읽지 않고 무시하므로 새 화면이 먼저 나가도 깨지지 않는다(`listMyBusinesses`와 같은 opt-in 규칙). */
const operatorCustomerContactPhoneQuerySchema = z.strictObject({
  include: z.literal("contact-name").optional(),
}).meta({ id: "OperatorCustomerContactPhoneQuery" });

const workspacePathSchema = z.strictObject({ workspaceId: positiveBigintTextSchema });
const workspaceBusinessPathSchema = workspacePathSchema.safeExtend({ businessId: positiveBigintTextSchema });

/** 운영자 권한(`app.operator_grant`)이 있어야 한다. 권한의 권위는 서버 `OperatorGuard`다(ADR 0089 결정 9). */
const operatorProblems = {
  ...unauthenticatedProblemResponse,
  403: { description: "신뢰하지 않는 Origin 또는 운영자 권한 없음", schema: problemDetailsSchema },
  500: { description: "예상하지 못한 서버 결함", schema: problemDetailsSchema },
  503: { description: "데이터베이스 또는 인증 의존성을 사용할 수 없음", schema: problemDetailsSchema },
} as const;

const versioning = { kind: "uri", prefix: "api", version: "1" } as const;
const tags = ["운영자 고객"];

export const operatorCustomerV1Operations = {
  listOperatorCustomers: defineOperation({
    method: "get",
    versioning,
    route: { resource: "operator", segments: ["customers"] },
    operationId: "listOperatorCustomers",
    implementationOwner: "server",
    summary: "고객(계정)을 검색어·상태 칩·최근 변경으로 거르고 정렬해 50줄씩 낸다. 칩마다 고객 수를 함께 싣는다.",
    tags,
    pathSchema: z.undefined(),
    querySchema: operatorCustomerListQuerySchema,
    bodySchema: z.undefined(),
    successResponses: {
      200: { description: "고객 목록 조회 성공", schema: operatorCustomerListV1ResponseSchema },
    },
    problemResponses: { ...operatorProblems, 400: { description: "검색 조건이 유효하지 않음", schema: problemDetailsSchema } },
  }),
  getOperatorCustomer: defineOperation({
    method: "get",
    versioning,
    route: { resource: "operator", segments: ["customers", pathParameter("workspaceId")] },
    operationId: "getOperatorCustomer",
    implementationOwner: "server",
    summary: "고객 한 명의 이름·로그인 메일·사업장 줄(지금 값을 받는지)·이용권 요약을 조회한다.",
    tags,
    pathSchema: workspacePathSchema,
    querySchema: operatorCustomerQuerySchema.default({}),
    bodySchema: z.undefined(),
    successResponses: {
      200: { description: "고객 조회 성공", schema: operatorCustomerV1ResponseSchema },
    },
    problemResponses: {
      ...operatorProblems,
      400: { description: "경로 또는 query 형식 오류", schema: problemDetailsSchema },
      404: { description: "고객이 없음", schema: problemDetailsSchema },
    },
  }),
  getOperatorCustomerContactPhone: defineOperation({
    method: "get",
    versioning,
    route: { resource: "operator", segments: ["customers", pathParameter("workspaceId"), "contact-phone"] },
    operationId: "getOperatorCustomerContactPhone",
    implementationOwner: "server",
    summary: "고객이 남긴 연락받을 번호(요청하면 이름)를 조회한다. 남기지 않았으면 null이다.",
    tags,
    pathSchema: workspacePathSchema,
    querySchema: operatorCustomerContactPhoneQuerySchema.default({}),
    bodySchema: z.undefined(),
    successResponses: {
      200: { description: "연락받을 번호 조회 성공", schema: operatorCustomerContactPhoneV1ResponseSchema },
    },
    problemResponses: {
      ...operatorProblems,
      400: { description: "경로 또는 query 형식 오류", schema: problemDetailsSchema },
      404: { description: "고객이 없음", schema: problemDetailsSchema },
    },
  }),
  renameOperatorCustomer: defineOperation({
    method: "put",
    versioning,
    route: { resource: "operator", segments: ["customers", pathParameter("workspaceId"), "name"] },
    operationId: "renameOperatorCustomer",
    implementationOwner: "server",
    summary: "운영자가 붙이는 고객 이름을 통째로 바꾸고 바뀐 고객을 돌려준다. null이면 지워 상호 이름으로 돌아간다.",
    tags,
    pathSchema: workspacePathSchema,
    querySchema: z.undefined(),
    bodySchema: renameOperatorCustomerCommandSchema,
    successResponses: {
      200: { description: "바꾼 뒤의 고객", schema: operatorCustomerV1ResponseSchema },
    },
    problemResponses: {
      ...operatorProblems,
      400: { description: "이름 형식 오류", schema: problemDetailsSchema },
      404: { description: "고객이 없음", schema: problemDetailsSchema },
    },
  }),
  revokeOperatorCustomerBusiness: defineOperation({
    method: "delete",
    versioning,
    route: { resource: "operator", segments: ["customers", pathParameter("workspaceId"), "businesses", pathParameter("businessId")] },
    operationId: "revokeOperatorCustomerBusiness",
    implementationOwner: "server",
    summary: "운영자가 고객 한 명의 사업장 하나를 그 계정에서 빼고 뺀 뒤의 고객을 돌려준다. 행을 지우지 않고 회수 시각을 남긴다."
      + " 같은 사업자번호가 여러 계정에 있을 때 운영자가 하는 조치다(#473).",
    tags,
    pathSchema: workspaceBusinessPathSchema,
    querySchema: z.undefined(),
    bodySchema: z.undefined(),
    successResponses: {
      200: { description: "뺀 뒤의 고객", schema: operatorCustomerV1ResponseSchema },
    },
    problemResponses: {
      ...operatorProblems,
      400: { description: "경로 형식 오류", schema: problemDetailsSchema },
      404: { description: "고객이 없거나 그 고객의 지금 사업장이 아님", schema: problemDetailsSchema },
    },
  }),
  listOperatorCustomerChanges: defineOperation({
    method: "get",
    versioning,
    route: { resource: "operator", segments: ["customers", pathParameter("workspaceId"), "changes"] },
    operationId: "listOperatorCustomerChanges",
    implementationOwner: "server",
    summary: "고객 한 명의 계정 쪽 변경 기록(사업장 등록·빼기, 넣을 지역 변경, 새 고객에서 빼기)을 최근 순으로, 새 고객 판정의 지금 값과 함께 조회한다.",
    tags,
    pathSchema: workspacePathSchema,
    querySchema: z.undefined(),
    bodySchema: z.undefined(),
    successResponses: {
      200: { description: "변경 기록 조회 성공", schema: operatorCustomerChangesV1ResponseSchema },
    },
    problemResponses: { ...operatorProblems, 404: { description: "고객이 없음", schema: problemDetailsSchema } },
  }),
  dismissOperatorNewCustomer: defineOperation({
    method: "post",
    versioning,
    route: { resource: "operator", segments: ["customers", pathParameter("workspaceId"), "new-customer-dismissal"] },
    operationId: "dismissOperatorNewCustomer",
    implementationOwner: "server",
    summary: "운영자가 고객을 새 고객에서 빼고 뺀 뒤의 변경 기록을 돌려준다. 이미 뺐으면 그대로 성공한다."
      + " 이용권 이력이 있거나 사업장을 등록한 적이 없는 고객은 새 고객이 아니라 409다.",
    tags,
    pathSchema: workspacePathSchema,
    querySchema: z.undefined(),
    bodySchema: z.undefined(),
    successResponses: {
      200: { description: "뺀 뒤의 변경 기록", schema: operatorCustomerChangesV1ResponseSchema },
    },
    problemResponses: {
      ...operatorProblems,
      400: { description: "경로 형식 오류", schema: problemDetailsSchema },
      404: { description: "고객이 없음", schema: problemDetailsSchema },
      409: { description: "새 고객이 아님", schema: problemDetailsSchema },
    },
  }),
} as const;

export const operatorCustomerV1OperationRegistry = createOperationRegistry([
  operatorCustomerV1Operations.listOperatorCustomers,
  operatorCustomerV1Operations.getOperatorCustomer,
  operatorCustomerV1Operations.getOperatorCustomerContactPhone,
  operatorCustomerV1Operations.renameOperatorCustomer,
  operatorCustomerV1Operations.revokeOperatorCustomerBusiness,
  operatorCustomerV1Operations.listOperatorCustomerChanges,
  operatorCustomerV1Operations.dismissOperatorNewCustomer,
] as const);

export type OperatorCustomerListV1Response = z.infer<typeof operatorCustomerListV1ResponseSchema>;
export type OperatorCustomerQuery = z.output<typeof operatorCustomerQuerySchema>;
export type OperatorCustomerV1Response = z.infer<typeof operatorCustomerV1ResponseSchema>;
export type OperatorCustomerChangesV1Response = z.infer<typeof operatorCustomerChangesV1ResponseSchema>;
export type OperatorCustomerContactPhoneV1Response = z.infer<typeof operatorCustomerContactPhoneV1ResponseSchema>;
export type OperatorCustomerContactPhoneQuery = z.output<typeof operatorCustomerContactPhoneQuerySchema>;
