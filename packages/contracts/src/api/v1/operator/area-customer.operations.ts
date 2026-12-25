/** @module 책임: v1 운영자 지역별 고객 사업장 보기와 고객 한 명의 지역별 수 보기 operation의 semantic route와 상태별 schema를 소유한다(#1435). */
import { z } from "zod";

import { positiveBigintTextSchema } from "../../../atoms/identifier";
import { problemDetailsSchema, unauthenticatedProblemResponse } from "../../../common/problem-details";
import { createOperationRegistry, defineOperation, pathParameter } from "../../operation";
import { operatorAreaCustomersSchema, operatorCustomerAreaCountsSchema } from "./area-customer.resource";

const operatorAreaCustomersV1ResponseSchema = operatorAreaCustomersSchema.meta({ id: "OperatorAreaCustomersV1Response" });
const operatorCustomerAreaCountsV1ResponseSchema = operatorCustomerAreaCountsSchema.meta({ id: "OperatorCustomerAreaCountsV1Response" });

/** 운영자 권한(`app.operator_grant`)이 있어야 한다. 다른 고객의 수는 고객 화면에 열지 않는다(PDR-0044 결정 5). */
const operatorProblems = {
  ...unauthenticatedProblemResponse,
  403: { description: "신뢰하지 않는 Origin 또는 운영자 권한 없음", schema: problemDetailsSchema },
  500: { description: "예상하지 못한 서버 결함", schema: problemDetailsSchema },
  503: { description: "데이터베이스 또는 인증 의존성을 사용할 수 없음", schema: problemDetailsSchema },
} as const;

const versioning = { kind: "uri", prefix: "api", version: "1" } as const;
const tags = ["운영자 지역별 고객"];

export const operatorAreaCustomerV1Operations = {
  listOperatorAreaCustomers: defineOperation({
    method: "get",
    versioning,
    route: { resource: "operator", segments: ["area-customers"] },
    operationId: "listOperatorAreaCustomers",
    implementationOwner: "server",
    summary: "eaT 참가제한지역마다 받을 사업장 수와 지금 이용 중인 고객의 사업장을 조회한다.",
    tags,
    pathSchema: z.undefined(),
    querySchema: z.undefined(),
    bodySchema: z.undefined(),
    successResponses: {
      200: { description: "지역별 고객 사업장 조회 성공", schema: operatorAreaCustomersV1ResponseSchema },
    },
    problemResponses: operatorProblems,
  }),
  getOperatorCustomerAreaCounts: defineOperation({
    method: "get",
    versioning,
    route: { resource: "operator", segments: ["customers", pathParameter("workspaceId"), "area-counts"] },
    operationId: "getOperatorCustomerAreaCounts",
    implementationOwner: "server",
    summary: "고객 한 명의 사업장마다 드는 eaT 참가제한지역과 그 지역의 받을 사업장 수, 지금 고객 사업장 수를 조회한다.",
    tags,
    pathSchema: z.strictObject({ workspaceId: positiveBigintTextSchema }),
    querySchema: z.undefined(),
    bodySchema: z.undefined(),
    successResponses: {
      200: { description: "고객 사업장의 지역별 수 조회 성공", schema: operatorCustomerAreaCountsV1ResponseSchema },
    },
    problemResponses: { ...operatorProblems, 404: { description: "고객이 없음", schema: problemDetailsSchema } },
  }),
} as const;

export const operatorAreaCustomerV1OperationRegistry = createOperationRegistry([
  operatorAreaCustomerV1Operations.listOperatorAreaCustomers,
  operatorAreaCustomerV1Operations.getOperatorCustomerAreaCounts,
] as const);

export type OperatorAreaCustomersV1Response = z.infer<typeof operatorAreaCustomersV1ResponseSchema>;
export type OperatorCustomerAreaCountsV1Response = z.infer<typeof operatorCustomerAreaCountsV1ResponseSchema>;
