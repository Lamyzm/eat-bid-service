/** @module 책임: v1 운영자 업체 검색·최근 본 업체 목록·고른 업체 남기기 operation의 semantic route와 상태별 schema를 소유한다(#251). */
import { z } from "zod";

import { positiveBigintTextSchema } from "../../../atoms/identifier";
import { problemDetailsSchema, unauthenticatedProblemResponse } from "../../../common/problem-details";
import { createOperationRegistry, defineOperation, pathParameter } from "../../operation";
import {
  maxOperatorFirmCandidates,
  maxOperatorRecentFirms,
  operatorFirmCandidateSchema,
  operatorFirmSearchQuerySchema,
  operatorRecentFirmSchema,
} from "./firm.resource";

/** 이름이나 번호가 똑같은 업체를 먼저, 그다음 가장 최근에 명단에 오른 업체부터다. */
const operatorFirmSearchV1ResponseSchema = z.strictObject({
  firms: z.array(operatorFirmCandidateSchema).max(maxOperatorFirmCandidates),
}).meta({ id: "OperatorFirmSearchV1Response" });

/** 마지막으로 본 시각이 늦은 것부터다. 남기기 응답도 같은 목록을 돌려줘 화면이 다시 읽지 않는다. */
const operatorRecentFirmsV1ResponseSchema = z.strictObject({
  firms: z.array(operatorRecentFirmSchema).max(maxOperatorRecentFirms),
}).meta({ id: "OperatorRecentFirmsV1Response" });

const recentFirmPathSchema = z.strictObject({ supplierPartyId: positiveBigintTextSchema });

/**
 * 운영자 권한(`app.operator_grant`)이 있어야 한다. 없으면 403이다. 손님 화면에는 업체 막대가 없다 — 남의 업체를 보는 도구라
 * 손님에게 열리면 다른 업체의 시장이 펼쳐진다.
 */
const operatorProblems = {
  ...unauthenticatedProblemResponse,
  403: { description: "신뢰하지 않는 Origin 또는 운영자 권한 없음", schema: problemDetailsSchema },
  500: { description: "예상하지 못한 서버 결함", schema: problemDetailsSchema },
  503: { description: "데이터베이스 또는 인증 의존성을 사용할 수 없음", schema: problemDetailsSchema },
} as const;

export const operatorFirmV1Operations = {
  searchOperatorFirms: defineOperation({
    method: "get",
    versioning: { kind: "uri", prefix: "api", version: "1" },
    route: { resource: "operator", segments: ["firms"] },
    operationId: "searchOperatorFirms",
    implementationOwner: "server",
    summary: "사업자번호(전부나 앞부분) 또는 eaT 업체명 일부로 업체를 찾는다."
      + " 후보마다 가장 최근에 오른 명단의 개찰 시각과 그 공고의 참가제한지역을 싣는다.",
    tags: ["운영자 업체 둘러보기"],
    pathSchema: z.undefined(),
    querySchema: operatorFirmSearchQuerySchema,
    bodySchema: z.undefined(),
    successResponses: {
      200: { description: "업체 검색 성공", schema: operatorFirmSearchV1ResponseSchema },
    },
    problemResponses: { ...operatorProblems, 400: { description: "검색어가 유효하지 않음", schema: problemDetailsSchema } },
  }),
  listOperatorRecentFirms: defineOperation({
    method: "get",
    versioning: { kind: "uri", prefix: "api", version: "1" },
    route: { resource: "operator", segments: ["recent-firms"] },
    operationId: "listOperatorRecentFirms",
    implementationOwner: "server",
    summary: "요청한 운영자가 최근에 고른 업체를 마지막으로 본 시각이 늦은 것부터 낸다.",
    tags: ["운영자 업체 둘러보기"],
    pathSchema: z.undefined(),
    querySchema: z.undefined(),
    bodySchema: z.undefined(),
    successResponses: {
      200: { description: "최근 본 업체 조회 성공", schema: operatorRecentFirmsV1ResponseSchema },
    },
    problemResponses: operatorProblems,
  }),
  recordOperatorRecentFirm: defineOperation({
    method: "put",
    versioning: { kind: "uri", prefix: "api", version: "1" },
    route: { resource: "operator", segments: ["recent-firms", pathParameter("supplierPartyId")] },
    operationId: "recordOperatorRecentFirm",
    implementationOwner: "server",
    summary: "고른 업체를 요청한 운영자의 최근 본 업체 맨 앞에 남기고 바뀐 목록을 돌려준다."
      + " 같은 업체를 다시 고르면 시각만 바뀐다.",
    tags: ["운영자 업체 둘러보기"],
    pathSchema: recentFirmPathSchema,
    querySchema: z.undefined(),
    bodySchema: z.undefined(),
    successResponses: {
      200: { description: "남긴 뒤의 최근 본 업체", schema: operatorRecentFirmsV1ResponseSchema },
    },
    problemResponses: {
      ...operatorProblems,
      400: { description: "업체 번호 형식 오류", schema: problemDetailsSchema },
      404: { description: "업체가 없음", schema: problemDetailsSchema },
    },
  }),
} as const;

export const operatorFirmV1OperationRegistry = createOperationRegistry([
  operatorFirmV1Operations.searchOperatorFirms,
  operatorFirmV1Operations.listOperatorRecentFirms,
  operatorFirmV1Operations.recordOperatorRecentFirm,
] as const);

export type OperatorFirmSearchV1Response = z.infer<typeof operatorFirmSearchV1ResponseSchema>;
export type OperatorRecentFirmsV1Response = z.infer<typeof operatorRecentFirmsV1ResponseSchema>;
