/** @module 책임: v1 운영자 사업장 지역 보기·바꾸기와 지역 모르는 사업장 목록 operation의 semantic route와 상태별 schema를 소유한다(#482). */
import { z } from "zod";

import { positiveBigintTextSchema } from "../../../atoms/identifier";
import { instantTextSchema } from "../../../atoms/instant";
import { problemDetailsSchema, unauthenticatedProblemResponse } from "../../../common/problem-details";
import { createOperationRegistry, defineOperation, pathParameter } from "../../operation";
import {
  maxOperatorUnsetBusinesses,
  operatorBusinessAreaSchema,
  operatorUnsetBusinessSchema,
  setOperatorBusinessAreasCommandSchema,
} from "./business-area.resource";

/** 고객 한 명의 지금 사업장마다 한 줄, 등록 순서다. 지역은 기준 시각에서 거슬러 12달 투찰로 가른다. */
const operatorBusinessAreasV1ResponseSchema = z.strictObject({
  workspaceId: positiveBigintTextSchema,
  businesses: z.array(operatorBusinessAreaSchema).max(100),
  asOf: instantTextSchema,
}).meta({ id: "OperatorBusinessAreasV1Response" });

/** 모든 고객의 지금 사업장 가운데 지역을 모르는 사업장이다. 오래 기다린 줄(등록 이른 순)이 먼저다. */
const operatorUnsetBusinessesV1ResponseSchema = z.strictObject({
  items: z.array(operatorUnsetBusinessSchema).max(maxOperatorUnsetBusinesses),
  truncated: z.boolean(),
  asOf: instantTextSchema,
}).meta({ id: "OperatorUnsetBusinessesV1Response" });

const workspacePathSchema = z.strictObject({ workspaceId: positiveBigintTextSchema });
const workspaceBusinessPathSchema = workspacePathSchema.safeExtend({ businessId: positiveBigintTextSchema });

/** 운영자 권한(`app.operator_grant`)이 있어야 한다. 지역은 고객이 받을 공고 목록을 정하므로 고객 화면에 열지 않는다(ADR 0089 결정 9). */
const operatorProblems = {
  ...unauthenticatedProblemResponse,
  403: { description: "신뢰하지 않는 Origin 또는 운영자 권한 없음", schema: problemDetailsSchema },
  500: { description: "예상하지 못한 서버 결함", schema: problemDetailsSchema },
  503: { description: "데이터베이스 또는 인증 의존성을 사용할 수 없음", schema: problemDetailsSchema },
} as const;

const versioning = { kind: "uri", prefix: "api", version: "1" } as const;
const tags = ["운영자 사업장 지역"];

export const operatorBusinessAreaV1Operations = {
  getOperatorBusinessAreas: defineOperation({
    method: "get",
    versioning,
    route: { resource: "operator", segments: ["customers", pathParameter("workspaceId"), "business-areas"] },
    operationId: "getOperatorBusinessAreas",
    implementationOwner: "server",
    summary: "고객 한 명의 사업장마다 넣을 공고 지역(eaT 참가제한지역)과 그 출처(지난 투찰·운영자·모름)를 조회한다.",
    tags,
    pathSchema: workspacePathSchema,
    querySchema: z.undefined(),
    bodySchema: z.undefined(),
    successResponses: {
      200: { description: "사업장 지역 조회 성공", schema: operatorBusinessAreasV1ResponseSchema },
    },
    problemResponses: { ...operatorProblems, 404: { description: "고객이 없음", schema: problemDetailsSchema } },
  }),
  setOperatorBusinessAreas: defineOperation({
    method: "put",
    versioning,
    route: {
      resource: "operator",
      segments: ["customers", pathParameter("workspaceId"), "businesses", pathParameter("businessId"), "eligibility-areas"],
    },
    operationId: "setOperatorBusinessAreas",
    implementationOwner: "server",
    summary: "고객 사업장 하나에 운영자가 정한 eaT 참가제한지역을 통째로 바꾸고, 바꾼 뒤 그 고객의 사업장 지역을 돌려준다."
      + " 지난 투찰 지역이 있는 사업장은 목록이 투찰 기록을 따른다.",
    tags,
    pathSchema: workspaceBusinessPathSchema,
    querySchema: z.undefined(),
    bodySchema: setOperatorBusinessAreasCommandSchema,
    successResponses: {
      200: { description: "바꾼 뒤의 사업장 지역", schema: operatorBusinessAreasV1ResponseSchema },
    },
    problemResponses: {
      ...operatorProblems,
      400: { description: "요청 형식 오류 또는 참가제한지역이 아닌 코드", schema: problemDetailsSchema },
      404: { description: "고객이 없거나 그 고객의 지금 사업장이 아님", schema: problemDetailsSchema },
    },
  }),
  listOperatorUnsetBusinesses: defineOperation({
    method: "get",
    versioning,
    route: { resource: "operator", segments: ["business-areas", "unset"] },
    operationId: "listOperatorUnsetBusinesses",
    implementationOwner: "server",
    summary: "모든 고객의 지금 사업장 가운데 지난 12달 투찰도 운영자가 정한 지역도 없어 넣을 공고를 고를 수 없는 사업장을 낸다.",
    tags,
    pathSchema: z.undefined(),
    querySchema: z.undefined(),
    bodySchema: z.undefined(),
    successResponses: {
      200: { description: "지역 모르는 사업장 목록", schema: operatorUnsetBusinessesV1ResponseSchema },
    },
    problemResponses: operatorProblems,
  }),
} as const;

export const operatorBusinessAreaV1OperationRegistry = createOperationRegistry([
  operatorBusinessAreaV1Operations.getOperatorBusinessAreas,
  operatorBusinessAreaV1Operations.setOperatorBusinessAreas,
  operatorBusinessAreaV1Operations.listOperatorUnsetBusinesses,
] as const);

export type OperatorBusinessAreasV1Response = z.infer<typeof operatorBusinessAreasV1ResponseSchema>;
export type OperatorUnsetBusinessesV1Response = z.infer<typeof operatorUnsetBusinessesV1ResponseSchema>;
