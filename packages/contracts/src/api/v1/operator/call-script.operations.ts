/** @module 책임: v1 운영자가 통화하면서 보는 글의 읽기와 저장 operation의 semantic route와 상태별 schema를 소유한다(ADR 0158). */
import { z } from "zod";

import { problemDetailsSchema, unauthenticatedProblemResponse } from "../../../common/problem-details";
import { createOperationRegistry, defineOperation } from "../../operation";
import {
  operatorCallScriptRevisionSchema,
  operatorCallScriptSaveOutcomeSchema,
  setOperatorCallScriptCommandSchema,
} from "./call-script.resource";

/** `current`가 null이면 아직 글을 쓰지 않은 것이다. 읽지 못한 것과 다르다. */
const operatorCallScriptV1ResponseSchema = z.strictObject({
  current: operatorCallScriptRevisionSchema.nullable(),
}).meta({ id: "OperatorCallScriptV1Response" });

/** 운영자 권한(`app.operator_grant`)이 있어야 한다. */
const operatorProblems = {
  ...unauthenticatedProblemResponse,
  403: { description: "신뢰하지 않는 Origin 또는 운영자 권한 없음", schema: problemDetailsSchema },
  500: { description: "예상하지 못한 서버 결함", schema: problemDetailsSchema },
  503: { description: "데이터베이스 또는 인증 의존성을 사용할 수 없음", schema: problemDetailsSchema },
} as const;

const versioning = { kind: "uri", prefix: "api", version: "1" } as const;
const tags = ["운영자 업체 통화"];
const route = { resource: "operator", segments: ["call-script"] } as const;

export const operatorCallScriptV1Operations = {
  getOperatorCallScript: defineOperation({
    method: "get",
    versioning,
    route,
    operationId: "getOperatorCallScript",
    implementationOwner: "server",
    summary: "운영자가 통화하면서 보는 글의 지금 판을 조회한다. 아직 쓰지 않았으면 비어 있다고 답한다.",
    tags,
    pathSchema: z.undefined(),
    querySchema: z.undefined(),
    bodySchema: z.undefined(),
    successResponses: { 200: { description: "지금 글", schema: operatorCallScriptV1ResponseSchema } },
    problemResponses: operatorProblems,
  }),
  setOperatorCallScript: defineOperation({
    method: "put",
    versioning,
    route,
    operationId: "setOperatorCallScript",
    implementationOwner: "server",
    summary: "운영자가 통화하면서 보는 글을 바꾼다. 앞 글은 지우지 않는다. 고치는 사이에 다른 운영자가 저장했으면 저장하지 않고 지금 글을 돌려준다.",
    tags,
    pathSchema: z.undefined(),
    querySchema: z.undefined(),
    bodySchema: setOperatorCallScriptCommandSchema,
    successResponses: { 200: { description: "저장했거나 그사이 바뀐 것", schema: operatorCallScriptSaveOutcomeSchema } },
    problemResponses: { ...operatorProblems, 400: { description: "본문 형식 오류", schema: problemDetailsSchema } },
  }),
} as const;

export const operatorCallScriptV1OperationRegistry = createOperationRegistry([
  operatorCallScriptV1Operations.getOperatorCallScript,
  operatorCallScriptV1Operations.setOperatorCallScript,
] as const);

export type OperatorCallScriptV1Response = z.infer<typeof operatorCallScriptV1ResponseSchema>;
