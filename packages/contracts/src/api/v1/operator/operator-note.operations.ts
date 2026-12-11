/**
 * @module 책임: v1 운영자 연락 기록(고객·업체 판 읽기·남기기, 숨기기, 고객 목록 기록 조각) operation의 semantic route와 상태별 schema를 소유한다
 * (ADR 0094 결정 2·3, admin-ia spec §2, #695).
 */
import { z } from "zod";

import { positiveBigintTextSchema } from "../../../atoms/identifier";
import { problemDetailsSchema, unauthenticatedProblemResponse } from "../../../common/problem-details";
import { createOperationRegistry, defineOperation, pathParameter } from "../../operation";
import {
  addOperatorNoteCommandSchema,
  operatorCustomerNoteMatchesSchema,
  operatorCustomerNoteMatchQuerySchema,
  operatorNoteBoardSchema,
} from "./operator-note.resource";

const customerPathSchema = z.strictObject({ workspaceId: positiveBigintTextSchema });
const firmPathSchema = z.strictObject({ supplierPartyId: positiveBigintTextSchema });
const notePathSchema = z.strictObject({ noteId: positiveBigintTextSchema });

/** 운영자 권한(`app.operator_grant`)이 있어야 한다. 권한의 권위는 서버 `OperatorGuard`다(ADR 0089 결정 9). */
const operatorProblems = {
  ...unauthenticatedProblemResponse,
  403: { description: "신뢰하지 않는 Origin 또는 운영자 권한 없음", schema: problemDetailsSchema },
  500: { description: "예상하지 못한 서버 결함", schema: problemDetailsSchema },
  503: { description: "데이터베이스 또는 인증 의존성을 사용할 수 없음", schema: problemDetailsSchema },
} as const;

const addProblems = {
  ...operatorProblems,
  400: {
    description: "본문 형식 오류, 오늘이거나 지난 날짜, 또는 지금 다시 연락할 날이 오늘이거나 지났는데 새 날이나 날 비우기를 고르지 않음",
    schema: problemDetailsSchema,
  },
  409: { description: "같은 requestId로 다른 대상이나 다른 내용의 기록이 이미 있음", schema: problemDetailsSchema },
} as const;

const versioning = { kind: "uri", prefix: "api", version: "1" } as const;
const tags = ["운영자 연락 기록"];
const boardResponse = { 200: { description: "연락 기록 판", schema: operatorNoteBoardSchema } } as const;

export const operatorNoteV1Operations = {
  listOperatorCustomerNotes: defineOperation({
    method: "get",
    versioning,
    route: { resource: "operator", segments: ["customers", pathParameter("workspaceId"), "notes"] },
    operationId: "listOperatorCustomerNotes",
    implementationOwner: "server",
    summary: "고객 한 명의 연락 기록(최근 순)과 숨긴 기록, 지금 다시 연락할 날을 조회한다. 업체 기록과 합치지 않는다.",
    tags,
    pathSchema: customerPathSchema,
    querySchema: z.undefined(),
    bodySchema: z.undefined(),
    successResponses: boardResponse,
    problemResponses: {
      ...operatorProblems,
      400: { description: "경로 형식 오류", schema: problemDetailsSchema },
      404: { description: "고객이 없음", schema: problemDetailsSchema },
    },
  }),
  addOperatorCustomerNote: defineOperation({
    method: "post",
    versioning,
    route: { resource: "operator", segments: ["customers", pathParameter("workspaceId"), "notes"] },
    operationId: "addOperatorCustomerNote",
    implementationOwner: "server",
    summary: "고객 한 명에게 연락 기록 한 줄을 남기고, 다시 연락할 날이 바뀌면 그 변경을 같은 거래로 남긴 뒤 판을 돌려준다.",
    tags,
    pathSchema: customerPathSchema,
    querySchema: z.undefined(),
    bodySchema: addOperatorNoteCommandSchema,
    successResponses: boardResponse,
    problemResponses: { ...addProblems, 404: { description: "고객이 없음", schema: problemDetailsSchema } },
  }),
  listOperatorFirmNotes: defineOperation({
    method: "get",
    versioning,
    route: { resource: "operator", segments: ["firms", pathParameter("supplierPartyId"), "notes"] },
    operationId: "listOperatorFirmNotes",
    implementationOwner: "server",
    summary: "업체 한 곳의 연락 기록(최근 순)과 숨긴 기록, 지금 다시 연락할 날을 조회한다. 그 업체가 고객 사업장이어도 고객 기록과 합치지 않는다.",
    tags,
    pathSchema: firmPathSchema,
    querySchema: z.undefined(),
    bodySchema: z.undefined(),
    successResponses: boardResponse,
    problemResponses: {
      ...operatorProblems,
      400: { description: "경로 형식 오류", schema: problemDetailsSchema },
      404: { description: "업체가 없음", schema: problemDetailsSchema },
    },
  }),
  addOperatorFirmNote: defineOperation({
    method: "post",
    versioning,
    route: { resource: "operator", segments: ["firms", pathParameter("supplierPartyId"), "notes"] },
    operationId: "addOperatorFirmNote",
    implementationOwner: "server",
    summary: "업체 한 곳에 연락 기록 한 줄을 남기고, 다시 연락할 날이 바뀌면 그 변경을 같은 거래로 남긴 뒤 판을 돌려준다.",
    tags,
    pathSchema: firmPathSchema,
    querySchema: z.undefined(),
    bodySchema: addOperatorNoteCommandSchema,
    successResponses: boardResponse,
    problemResponses: { ...addProblems, 404: { description: "업체가 없음", schema: problemDetailsSchema } },
  }),
  /**
   * 고객 목록 줄의 기록 조각이다. 목록 응답에 칸을 더하지 않고 따로 둔다 — 배포 중 옛 화면(strictObject)이 새 칸을 만나 목록 전체를
   * 거부하지 않게 한다. 경로는 `customers/{workspaceId}`와 겹치지 않게 자원 이름을 따로 쓴다.
   */
  listOperatorCustomerNoteMatches: defineOperation({
    method: "get",
    versioning,
    route: { resource: "operator", segments: ["customer-note-matches"] },
    operationId: "listOperatorCustomerNoteMatches",
    implementationOwner: "server",
    summary: "고객 목록 검색어가 다른 칸에는 없고 숨기지 않은 고객 연락 기록 글에만 걸린 고객마다, 걸린 가장 최근 기록 한 줄을 조회한다.",
    tags,
    pathSchema: z.undefined(),
    querySchema: operatorCustomerNoteMatchQuerySchema,
    bodySchema: z.undefined(),
    successResponses: { 200: { description: "기록 글로만 걸린 고객과 그 기록", schema: operatorCustomerNoteMatchesSchema } },
    problemResponses: { ...operatorProblems, 400: { description: "검색어 형식 오류", schema: problemDetailsSchema } },
  }),
  retractOperatorNote: defineOperation({
    method: "post",
    versioning,
    route: { resource: "operator", segments: ["notes", pathParameter("noteId"), "retraction"] },
    operationId: "retractOperatorNote",
    implementationOwner: "server",
    summary: "연락 기록 한 줄의 글을 가리고 그 대상의 판을 돌려준다. 줄과 처리자는 남고 다시 연락할 날은 바뀌지 않는다. 이미 가렸으면 그대로 성공한다.",
    tags,
    pathSchema: notePathSchema,
    querySchema: z.undefined(),
    bodySchema: z.undefined(),
    successResponses: boardResponse,
    problemResponses: {
      ...operatorProblems,
      400: { description: "경로 형식 오류", schema: problemDetailsSchema },
      404: { description: "기록이 없음", schema: problemDetailsSchema },
    },
  }),
} as const;

export const operatorNoteV1OperationRegistry = createOperationRegistry([
  operatorNoteV1Operations.listOperatorCustomerNotes,
  operatorNoteV1Operations.addOperatorCustomerNote,
  operatorNoteV1Operations.listOperatorFirmNotes,
  operatorNoteV1Operations.addOperatorFirmNote,
  operatorNoteV1Operations.retractOperatorNote,
  operatorNoteV1Operations.listOperatorCustomerNoteMatches,
] as const);

export type OperatorNoteBoardV1Response = z.infer<typeof operatorNoteBoardSchema>;
export type OperatorCustomerNoteMatchesV1Response = z.infer<typeof operatorCustomerNoteMatchesSchema>;
