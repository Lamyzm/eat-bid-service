/** @module 책임: v1 업체 전화번호 칸 읽기, 적기, 지우기, 고르기 operation의 semantic route와 상태별 schema를 소유한다(ADR 0160). */
import { z } from "zod";

import { positiveBigintTextSchema } from "../../../atoms/identifier";
import { problemDetailsSchema, unauthenticatedProblemResponse } from "../../../common/problem-details";
import { createOperationRegistry, defineOperation, pathParameter } from "../../operation";
import {
  chooseOperatorFirmPhoneCommandSchema,
  operatorFirmPhoneEntrySeenQuerySchema,
  operatorFirmPhoneHoldersSchema,
  operatorFirmPhoneSourceKindSchema,
  operatorFirmPhonesSchema,
  saveOperatorFirmPhoneCommandSchema,
} from "./firm-phone.resource";

const firmPathSchema = z.strictObject({ supplierPartyId: positiveBigintTextSchema });

/** 운영자 권한(`app.operator_grant`)이 있어야 한다. 권한의 권위는 서버 `OperatorGuard`다(ADR 0089 결정 9). */
const problemResponses = {
  ...unauthenticatedProblemResponse,
  400: { description: "경로·query·본문 형식 오류", schema: problemDetailsSchema },
  403: { description: "신뢰하지 않는 Origin 또는 운영자 권한 없음", schema: problemDetailsSchema },
  404: { description: "업체가 없음", schema: problemDetailsSchema },
  500: { description: "예상하지 못한 서버 결함", schema: problemDetailsSchema },
  503: { description: "데이터베이스 또는 인증 의존성을 사용할 수 없음", schema: problemDetailsSchema },
} as const;

const versioning = { kind: "uri", prefix: "api", version: "1" } as const;
const tags = ["운영자 업체 영업"];
const successResponses = { 200: { description: "업체 한 곳의 전화번호 칸 전부", schema: operatorFirmPhonesSchema } } as const;
const unlessChanged = "그 칸이 그사이 바뀌었으면 쓰지 않고 지금 칸을 돌려준다.";

export const operatorFirmPhoneV1Operations = {
  // `firms/{supplierPartyId}`와 겹치지 않게 업체 번호 자리 밖에 둔다.
  listOperatorFirmPhoneHolders: defineOperation({
    method: "get",
    versioning,
    route: { resource: "operator", segments: ["firm-phone-holders"] },
    operationId: "listOperatorFirmPhoneHolders",
    implementationOwner: "server",
    summary: "전화번호가 하나라도 적혀 있는 업체의 번호 목록이다. 전화번호 자체는 싣지 않는다.",
    tags,
    pathSchema: z.undefined(),
    querySchema: z.undefined(),
    bodySchema: z.undefined(),
    successResponses: { 200: { description: "전화번호가 있는 업체 목록", schema: operatorFirmPhoneHoldersSchema } },
    problemResponses: {
      ...unauthenticatedProblemResponse,
      403: problemResponses[403],
      500: problemResponses[500],
      503: problemResponses[503],
    },
  }),
  getOperatorFirmPhones: defineOperation({
    method: "get",
    versioning,
    route: { resource: "operator", segments: ["firms", pathParameter("supplierPartyId"), "phones"] },
    operationId: "getOperatorFirmPhones",
    implementationOwner: "server",
    summary: "업체의 전화번호를 출처마다 읽는다. 전화에 쓰는 번호와, 번호를 지운 칸의 까닭을 함께 싣는다.",
    tags,
    pathSchema: firmPathSchema,
    querySchema: z.undefined(),
    bodySchema: z.undefined(),
    successResponses,
    problemResponses,
  }),
  saveOperatorFirmPhone: defineOperation({
    method: "put",
    versioning,
    route: { resource: "operator", segments: ["firms", pathParameter("supplierPartyId"), "phones"] },
    operationId: "saveOperatorFirmPhone",
    implementationOwner: "server",
    summary: `운영자가 찾은 번호를 그 출처의 칸에 적는다. 전화에 쓰는 번호가 없던 업체면 이 번호를 쓴다. ${unlessChanged}`,
    tags,
    pathSchema: firmPathSchema,
    querySchema: operatorFirmPhoneEntrySeenQuerySchema,
    bodySchema: saveOperatorFirmPhoneCommandSchema,
    successResponses,
    problemResponses,
  }),
  removeOperatorFirmPhone: defineOperation({
    method: "delete",
    versioning,
    route: { resource: "operator", segments: ["firms", pathParameter("supplierPartyId"), "phones", pathParameter("source")] },
    operationId: "removeOperatorFirmPhone",
    implementationOwner: "server",
    summary: `칸의 번호를 지운다. 전화에 쓰던 번호를 지워도 다른 번호를 대신 고르지 않는다. ${unlessChanged}`,
    tags,
    pathSchema: firmPathSchema.safeExtend({ source: operatorFirmPhoneSourceKindSchema }),
    querySchema: operatorFirmPhoneEntrySeenQuerySchema,
    bodySchema: z.undefined(),
    successResponses,
    problemResponses,
  }),
  chooseOperatorFirmPhone: defineOperation({
    method: "put",
    versioning,
    route: { resource: "operator", segments: ["firms", pathParameter("supplierPartyId"), "chosen-phone"] },
    operationId: "chooseOperatorFirmPhone",
    implementationOwner: "server",
    summary: `전화에 쓸 번호를 고른다. 업체마다 하나이고 앞에 고른 번호는 칸에 남는다. ${unlessChanged}`,
    tags,
    pathSchema: firmPathSchema,
    querySchema: operatorFirmPhoneEntrySeenQuerySchema,
    bodySchema: chooseOperatorFirmPhoneCommandSchema,
    successResponses,
    problemResponses,
  }),
} as const;

export const operatorFirmPhoneV1OperationRegistry = createOperationRegistry([
  operatorFirmPhoneV1Operations.listOperatorFirmPhoneHolders,
  operatorFirmPhoneV1Operations.getOperatorFirmPhones,
  operatorFirmPhoneV1Operations.saveOperatorFirmPhone,
  operatorFirmPhoneV1Operations.removeOperatorFirmPhone,
  operatorFirmPhoneV1Operations.chooseOperatorFirmPhone,
] as const);

export type OperatorFirmPhonesV1Response = z.infer<typeof operatorFirmPhonesSchema>;
