/** @module 책임: v1 운영자 투찰 기록 링크 읽기, 만들기, 끄기 operation의 semantic route와 상태별 schema를 소유한다(ADR 0163). */
import { z } from "zod";

import { positiveBigintTextSchema } from "../../../atoms/identifier";
import { problemDetailsSchema, unauthenticatedProblemResponse } from "../../../common/problem-details";
import { createOperationRegistry, defineOperation, pathParameter } from "../../operation";
import { issueOperatorFirmRecordLinkOutcomeSchema, operatorFirmRecordLinkStateSchema } from "./firm-record-link.resource";

const pathSchema = z.strictObject({ supplierPartyId: positiveBigintTextSchema });
const versioning = { kind: "uri", prefix: "api", version: "1" } as const;
const route = { resource: "operator", segments: ["firms", pathParameter("supplierPartyId"), "record-link"] } as const;
const tags = ["운영자 투찰 기록 링크"];

/** 운영자 권한(`app.operator_grant`)이 있어야 한다. 링크 값은 로그인 없이 기록을 여는 열쇠라 운영자에게만 낸다. */
const problemResponses = {
  ...unauthenticatedProblemResponse,
  400: { description: "경로 형식 오류", schema: problemDetailsSchema },
  403: { description: "신뢰하지 않는 Origin 또는 운영자 권한 없음", schema: problemDetailsSchema },
  500: { description: "예상하지 못한 서버 결함", schema: problemDetailsSchema },
  503: { description: "데이터베이스 또는 인증 의존성을 사용할 수 없음", schema: problemDetailsSchema },
} as const;

export const operatorFirmRecordLinkV1Operations = {
  getOperatorFirmRecordLink: defineOperation({
    method: "get",
    versioning,
    route,
    operationId: "getOperatorFirmRecordLink",
    implementationOwner: "server",
    summary: "업체에 보낼 투찰 기록이 있는지와 지금 열 수 있는 링크를 조회한다.",
    tags,
    pathSchema,
    querySchema: z.undefined(),
    bodySchema: z.undefined(),
    successResponses: { 200: { description: "기록과 링크의 지금 상태", schema: operatorFirmRecordLinkStateSchema } },
    problemResponses,
  }),
  issueOperatorFirmRecordLink: defineOperation({
    method: "put",
    versioning,
    route,
    operationId: "issueOperatorFirmRecordLink",
    implementationOwner: "server",
    summary: "투찰 기록 링크를 지금부터 90일 동안 열어 둔다. 끄지 않은 링크가 있으면 같은 값으로 기한만 다시 늘린다.",
    tags,
    pathSchema,
    querySchema: z.undefined(),
    bodySchema: z.undefined(),
    successResponses: { 200: { description: "링크를 만들었거나 보낼 기록이 없음", schema: issueOperatorFirmRecordLinkOutcomeSchema } },
    problemResponses,
  }),
  revokeOperatorFirmRecordLink: defineOperation({
    method: "delete",
    versioning,
    route,
    operationId: "revokeOperatorFirmRecordLink",
    implementationOwner: "server",
    summary: "투찰 기록 링크를 끈다. 끈 값은 다시 살리지 않고 다음에는 새 값을 만든다.",
    tags,
    pathSchema,
    querySchema: z.undefined(),
    bodySchema: z.undefined(),
    successResponses: { 200: { description: "끈 뒤의 상태", schema: operatorFirmRecordLinkStateSchema } },
    problemResponses,
  }),
} as const;

export const operatorFirmRecordLinkV1OperationRegistry = createOperationRegistry([
  operatorFirmRecordLinkV1Operations.getOperatorFirmRecordLink,
  operatorFirmRecordLinkV1Operations.issueOperatorFirmRecordLink,
  operatorFirmRecordLinkV1Operations.revokeOperatorFirmRecordLink,
] as const);
