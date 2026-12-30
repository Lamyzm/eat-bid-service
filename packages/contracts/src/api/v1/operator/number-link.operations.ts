/** @module 책임: v1 운영자 학습 업체 정하기와 연결 계정 미리 보기·정하기·바꾸기·취소 operation의 semantic route와 상태별 schema를 소유한다(ADR 0089 결정 3·4). */
import { z } from "zod";

import { positiveBigintTextSchema } from "../../../atoms/identifier";
import { problemDetailsSchema, unauthenticatedProblemResponse } from "../../../common/problem-details";
import { createOperationRegistry, defineOperation, pathParameter } from "../../operation";
import {
  designateLearnedFirmCommandSchema,
  learnedFirmDesignationResultSchema,
  linkBusinessNumberCommandSchema,
  numberLinkCommandResultSchema,
  numberLinkPreviewQuerySchema,
  numberLinkSituationSchema,
} from "./number-link.resource";

/**
 * 운영자 권한(`app.operator_grant`)이 있어야 한다. 없으면 403이다. 연결 계정은 번호가 한 공고에서 어느 번호들과
 * 다른 값을 받을지를 정하므로 학습 업체와 함께 고객 화면에 열지 않는다(ADR 0089 결정 9, ADR 0148 결정 4).
 */
const operatorProblems = {
  ...unauthenticatedProblemResponse,
  403: { description: "신뢰하지 않는 Origin 또는 운영자 권한 없음", schema: problemDetailsSchema },
  500: { description: "예상하지 못한 서버 결함", schema: problemDetailsSchema },
  503: { description: "데이터베이스 또는 인증 의존성을 사용할 수 없음", schema: problemDetailsSchema },
} as const;

const notFoundProblems = {
  ...operatorProblems,
  400: { description: "요청 형식 오류", schema: problemDetailsSchema },
  404: { description: "대상 계정·등록·결정이 없음", schema: problemDetailsSchema },
} as const;

// 사업자번호는 URL 값이 되지 않는다(AGENTS 2). 번호를 가리킬 때는 그 번호를 가진 등록의 숫자 id를 쓴다.
const registeredBusinessPathSchema = z.strictObject({ registeredBusinessId: positiveBigintTextSchema });
const numberLinkPathSchema = z.strictObject({ businessNumberLinkId: positiveBigintTextSchema });

export const operatorNumberLinkV1Operations = {
  designateLearnedFirm: defineOperation({
    method: "post",
    versioning: { kind: "uri", prefix: "api", version: "1" },
    route: { resource: "operator", segments: ["learned-firm-designations"] },
    operationId: "designateLearnedFirm",
    implementationOwner: "server",
    summary: "계정의 학습 업체를 정한다. 그 계정이 값을 받는 사업장의 업체여야 하고, 다음 값 계산 회차부터 학습 값이다.",
    tags: ["운영자 학습 업체·연결 계정"],
    pathSchema: z.undefined(),
    querySchema: z.undefined(),
    bodySchema: designateLearnedFirmCommandSchema,
    successResponses: {
      200: { description: "정했거나 정하지 못한 이유", schema: learnedFirmDesignationResultSchema },
    },
    problemResponses: notFoundProblems,
  }),
  previewNumberLink: defineOperation({
    method: "get",
    versioning: { kind: "uri", prefix: "api", version: "1" },
    route: { resource: "operator", segments: ["registered-businesses", pathParameter("registeredBusinessId"), "number-link-preview"] },
    operationId: "previewNumberLink",
    implementationOwner: "server",
    summary: "이 등록의 사업자번호를 고른 계정에 연결하면 계정마다 그 번호의 묶음이 어떻게 바뀌는지 본다. 아무것도 쓰지 않는다.",
    tags: ["운영자 학습 업체·연결 계정"],
    pathSchema: registeredBusinessPathSchema,
    querySchema: numberLinkPreviewQuerySchema,
    bodySchema: z.undefined(),
    successResponses: {
      200: { description: "연결 계정 미리 보기", schema: numberLinkSituationSchema },
    },
    problemResponses: notFoundProblems,
  }),
  linkBusinessNumber: defineOperation({
    method: "post",
    versioning: { kind: "uri", prefix: "api", version: "1" },
    route: { resource: "operator", segments: ["registered-businesses", pathParameter("registeredBusinessId"), "number-linking"] },
    operationId: "linkBusinessNumber",
    implementationOwner: "server",
    summary: "연결 계정이 없는 사업자번호를 고른 계정에 연결한다. 그 번호를 등록하지 않은 계정도 고를 수 있고, 등록과 학습 업체는 바꾸지 않는다.",
    tags: ["운영자 학습 업체·연결 계정"],
    pathSchema: registeredBusinessPathSchema,
    querySchema: z.undefined(),
    bodySchema: linkBusinessNumberCommandSchema,
    successResponses: {
      200: { description: "정했거나 정하지 못한 이유", schema: numberLinkCommandResultSchema },
    },
    problemResponses: notFoundProblems,
  }),
  relinkBusinessNumber: defineOperation({
    method: "post",
    versioning: { kind: "uri", prefix: "api", version: "1" },
    route: { resource: "operator", segments: ["registered-businesses", pathParameter("registeredBusinessId"), "number-relinking"] },
    operationId: "relinkBusinessNumber",
    implementationOwner: "server",
    summary: "정해진 연결 계정을 고른 계정으로 옮긴다. 새 결정 줄이 남고, 바뀐 일을 결과로 돌려준다.",
    tags: ["운영자 학습 업체·연결 계정"],
    pathSchema: registeredBusinessPathSchema,
    querySchema: z.undefined(),
    bodySchema: linkBusinessNumberCommandSchema,
    successResponses: {
      200: { description: "옮겼거나 옮기지 못한 이유", schema: numberLinkCommandResultSchema },
    },
    problemResponses: notFoundProblems,
  }),
  cancelNumberLink: defineOperation({
    method: "post",
    versioning: { kind: "uri", prefix: "api", version: "1" },
    route: { resource: "operator", segments: ["number-links", pathParameter("businessNumberLinkId"), "cancellation"] },
    operationId: "cancelNumberLink",
    implementationOwner: "server",
    summary: "그 사업자번호의 가장 나중 연결 계정 결정을 정한 날(KST) 안에 무른다.",
    tags: ["운영자 학습 업체·연결 계정"],
    pathSchema: numberLinkPathSchema,
    querySchema: z.undefined(),
    bodySchema: z.undefined(),
    successResponses: {
      200: { description: "물렀거나 무르지 못한 이유", schema: numberLinkCommandResultSchema },
    },
    problemResponses: notFoundProblems,
  }),
} as const;

export const operatorNumberLinkV1OperationRegistry = createOperationRegistry([
  operatorNumberLinkV1Operations.designateLearnedFirm,
  operatorNumberLinkV1Operations.previewNumberLink,
  operatorNumberLinkV1Operations.linkBusinessNumber,
  operatorNumberLinkV1Operations.relinkBusinessNumber,
  operatorNumberLinkV1Operations.cancelNumberLink,
] as const);
