/** @module 책임: v1 운영자 계정 이용권 조회·발급·연장·일괄 연장·취소·해지와 그 계정의 자리 조회·더하기·빼기 operation의 semantic route와 상태별 schema를 소유한다. */
import { z } from "zod";

import { positiveBigintTextSchema } from "../../../atoms/identifier";
import { problemDetailsSchema, unauthenticatedProblemResponse } from "../../../common/problem-details";
import { createOperationRegistry, defineOperation, pathParameter } from "../../operation";
import {
  accountPassCommandResultSchema,
  accountPassSeatCommandResultSchema,
  addAccountPassSeatCommandSchema,
  bulkAccountPassExtensionResultSchema,
  bulkExtendAccountPassCommandSchema,
  cancelAccountPassCommandSchema,
  extendAccountPassCommandSchema,
  grantAccountPassCommandSchema,
  operatorAccountPassSchema,
  operatorAccountPassSeatsSchema,
  removeAccountPassSeatCommandSchema,
  terminateAccountPassCommandSchema,
} from "./account-pass.resource";

const operatorAccountPassV1ResponseSchema = operatorAccountPassSchema.meta({ id: "OperatorAccountPassV1Response" });

const workspacePathSchema = z.strictObject({ workspaceId: positiveBigintTextSchema });
const seatPathSchema = z.strictObject({ workspaceId: positiveBigintTextSchema, marketSeatId: positiveBigintTextSchema });
const operatorAccountPassSeatsV1ResponseSchema = operatorAccountPassSeatsSchema.meta({ id: "OperatorAccountPassSeatsV1Response" });

/** 운영자 권한(`app.operator_grant`)이 있어야 한다. 권한의 권위는 서버 `OperatorGuard`다(ADR 0089 결정 9). */
const operatorProblems = {
  ...unauthenticatedProblemResponse,
  403: { description: "신뢰하지 않는 Origin 또는 운영자 권한 없음", schema: problemDetailsSchema },
  500: { description: "예상하지 못한 서버 결함", schema: problemDetailsSchema },
  503: { description: "데이터베이스 또는 인증 의존성을 사용할 수 없음", schema: problemDetailsSchema },
} as const;

const commandProblems = {
  ...operatorProblems,
  400: { description: "명령 형식 오류", schema: problemDetailsSchema },
} as const;

const workspaceCommandProblems = {
  ...commandProblems,
  404: { description: "계정이 없음", schema: problemDetailsSchema },
} as const;

const versioning = { kind: "uri", prefix: "api", version: "1" } as const;
const tags = ["운영자 계정 이용권"];

export const operatorAccountPassV1Operations = {
  getOperatorAccountPass: defineOperation({
    method: "get",
    versioning,
    route: { resource: "operator", segments: ["account-passes", pathParameter("workspaceId")] },
    operationId: "getOperatorAccountPass",
    implementationOwner: "server",
    summary: "계정 하나의 이용권 줄(취소한 줄 포함)과 변경 기록을 조회한다.",
    tags,
    pathSchema: workspacePathSchema,
    querySchema: z.undefined(),
    bodySchema: z.undefined(),
    successResponses: {
      200: { description: "이용권 조회 성공", schema: operatorAccountPassV1ResponseSchema },
    },
    problemResponses: { ...operatorProblems, 404: { description: "계정이 없음", schema: problemDetailsSchema } },
  }),
  grantAccountPass: defineOperation({
    method: "post",
    versioning,
    route: { resource: "operator", segments: ["account-passes", pathParameter("workspaceId")] },
    operationId: "grantAccountPass",
    implementationOwner: "server",
    summary: "이용 중이 아닌 계정에 오늘부터 이용권을 발급한다. 저장하지 못하면 이유를 결과로 돌려준다.",
    tags,
    pathSchema: workspacePathSchema,
    querySchema: z.undefined(),
    bodySchema: grantAccountPassCommandSchema,
    successResponses: {
      200: { description: "이용권을 발급했거나 발급하지 못한 이유", schema: accountPassCommandResultSchema },
    },
    problemResponses: workspaceCommandProblems,
  }),
  extendAccountPass: defineOperation({
    method: "post",
    versioning,
    route: { resource: "operator", segments: ["account-passes", pathParameter("workspaceId"), "extension"] },
    operationId: "extendAccountPass",
    implementationOwner: "server",
    summary: "이용권을 지금 끝 시각부터 잇는다. 끝난 계정이면 오늘부터 다시 준다.",
    tags,
    pathSchema: workspacePathSchema,
    querySchema: z.undefined(),
    bodySchema: extendAccountPassCommandSchema,
    successResponses: {
      200: { description: "이용권을 연장했거나 연장하지 못한 이유", schema: accountPassCommandResultSchema },
    },
    problemResponses: workspaceCommandProblems,
  }),
  cancelAccountPass: defineOperation({
    method: "post",
    versioning,
    route: { resource: "operator", segments: ["account-passes", pathParameter("workspaceId"), "cancellation"] },
    operationId: "cancelAccountPass",
    implementationOwner: "server",
    summary: "계정의 가장 나중 이용권 줄을 무른다. 오늘 발급한 줄은 오늘 안, 연장한 줄은 시작 전까지다.",
    tags,
    pathSchema: workspacePathSchema,
    querySchema: z.undefined(),
    bodySchema: cancelAccountPassCommandSchema,
    successResponses: {
      200: { description: "이용권 줄을 물렀거나 무르지 못한 이유", schema: accountPassCommandResultSchema },
    },
    problemResponses: workspaceCommandProblems,
  }),
  terminateAccountPass: defineOperation({
    method: "post",
    versioning,
    route: { resource: "operator", segments: ["account-passes", pathParameter("workspaceId"), "termination"] },
    operationId: "terminateAccountPass",
    implementationOwner: "server",
    summary: "해지 시점 뒤의 모든 이용권 기간(뒤에 연장해 둔 줄 포함)을 닫는다. 지난 날로 되감지 않는다.",
    tags,
    pathSchema: workspacePathSchema,
    querySchema: z.undefined(),
    bodySchema: terminateAccountPassCommandSchema,
    successResponses: {
      200: { description: "이용권을 해지했거나 해지하지 못한 이유", schema: accountPassCommandResultSchema },
    },
    problemResponses: workspaceCommandProblems,
  }),
  bulkExtendAccountPasses: defineOperation({
    method: "post",
    versioning,
    // 계정 경로(`account-passes/:workspaceId`)와 겹치지 않게 resource 이름을 따로 둔다.
    route: { resource: "operator", segments: ["account-pass-extensions"] },
    operationId: "bulkExtendAccountPasses",
    implementationOwner: "server",
    summary: "여러 계정의 이용권을 같은 기간·사유로 한 transaction에서 연장한다. 같은 요청 id는 실패한 계정만 다시 한다.",
    tags,
    pathSchema: z.undefined(),
    querySchema: z.undefined(),
    bodySchema: bulkExtendAccountPassCommandSchema,
    successResponses: {
      200: { description: "계정마다 연장 결과", schema: bulkAccountPassExtensionResultSchema },
    },
    problemResponses: commandProblems,
  }),
  getOperatorAccountPassSeats: defineOperation({
    method: "get",
    versioning,
    route: { resource: "operator", segments: ["account-passes", pathParameter("workspaceId"), "seats"] },
    operationId: "getOperatorAccountPassSeats",
    implementationOwner: "server",
    summary: "계정 하나의 자리 줄(끝난 줄·잘린 줄 포함)을 조회한다.",
    tags,
    pathSchema: workspacePathSchema,
    querySchema: z.undefined(),
    bodySchema: z.undefined(),
    successResponses: {
      200: { description: "자리 조회 성공", schema: operatorAccountPassSeatsV1ResponseSchema },
    },
    problemResponses: { ...operatorProblems, 404: { description: "계정이 없음", schema: problemDetailsSchema } },
  }),
  addAccountPassSeat: defineOperation({
    method: "post",
    versioning,
    route: { resource: "operator", segments: ["account-passes", pathParameter("workspaceId"), "seats"] },
    operationId: "addAccountPassSeat",
    implementationOwner: "server",
    summary: "이용 중인 계정에 자리 하나를 지금부터 이용권 끝까지 더한다. 찬 자리면 주인과 함께 거절한다.",
    tags,
    pathSchema: workspacePathSchema,
    querySchema: z.undefined(),
    bodySchema: addAccountPassSeatCommandSchema,
    successResponses: {
      200: { description: "자리를 더했거나 더하지 못한 이유", schema: accountPassSeatCommandResultSchema },
    },
    problemResponses: workspaceCommandProblems,
  }),
  removeAccountPassSeat: defineOperation({
    method: "post",
    versioning,
    route: { resource: "operator", segments: ["account-passes", pathParameter("workspaceId"), "seats", pathParameter("marketSeatId"), "removal"] },
    operationId: "removeAccountPassSeat",
    implementationOwner: "server",
    summary: "계정의 살아 있는 자리 줄 하나를 지금 끝낸다. 이용권은 그대로다.",
    tags,
    pathSchema: seatPathSchema,
    querySchema: z.undefined(),
    bodySchema: removeAccountPassSeatCommandSchema,
    successResponses: {
      200: { description: "자리를 뺐거나 빼지 못한 이유", schema: accountPassSeatCommandResultSchema },
    },
    problemResponses: workspaceCommandProblems,
  }),
} as const;

export const operatorAccountPassV1OperationRegistry = createOperationRegistry([
  operatorAccountPassV1Operations.getOperatorAccountPass,
  operatorAccountPassV1Operations.grantAccountPass,
  operatorAccountPassV1Operations.extendAccountPass,
  operatorAccountPassV1Operations.cancelAccountPass,
  operatorAccountPassV1Operations.terminateAccountPass,
  operatorAccountPassV1Operations.bulkExtendAccountPasses,
  operatorAccountPassV1Operations.getOperatorAccountPassSeats,
  operatorAccountPassV1Operations.addAccountPassSeat,
  operatorAccountPassV1Operations.removeAccountPassSeat,
] as const);

export type OperatorAccountPassV1Response = z.infer<typeof operatorAccountPassV1ResponseSchema>;
export type OperatorAccountPassSeatsV1Response = z.infer<typeof operatorAccountPassSeatsV1ResponseSchema>;
