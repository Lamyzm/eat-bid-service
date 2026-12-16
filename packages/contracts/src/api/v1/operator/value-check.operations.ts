/** @module 책임: v1 운영자 확인 대상 목록·넣기·빼기·성적 읽기 operation의 semantic route와 상태별 schema를 소유한다(ADR 0090 결정 8). */
import { z } from "zod";

import { positiveBigintTextSchema } from "../../../atoms/identifier";
import { instantTextSchema } from "../../../atoms/instant";
import { problemDetailsSchema, unauthenticatedProblemResponse } from "../../../common/problem-details";
import { createOperationRegistry, defineOperation, pathParameter } from "../../operation";
import {
  addValueCheckTargetCommandSchema,
  valueCheckCommandResultSchema,
  valueCheckTargetSchema,
} from "./value-check.resource";
import { valueCheckScoreQuerySchema, valueCheckScoreV1ResponseSchema } from "./value-check-score.resource";

/** 확인 중인 줄의 상한이다. 영업 상담 중인 업체만 넣으므로 몇십 줄이다. 넘으면 페이지를 만든다. */
export const maxValueCheckTargets = 200;

const valueCheckTargetsV1ResponseSchema = z.strictObject({
  // 지금 확인 중인(빼지 않은) 줄이다. 넣은 시각이 늦은 것부터다.
  targets: z.array(valueCheckTargetSchema).max(maxValueCheckTargets),
  asOf: instantTextSchema,
}).meta({ id: "ValueCheckTargetsV1Response" });

const valueCheckTargetPathSchema = z.strictObject({ valueCheckTargetId: positiveBigintTextSchema });

/**
 * 운영자 권한(`app.operator_grant`)이 있어야 한다. 없으면 403이다. 고객이 아닌 업체의 성적이라 손님 화면에 열지 않는다(ADR 0090 결정 6).
 * 서버는 줄만 쓰고 Argo를 내지 않는다 — 5분 예약이 집는다(결정 8).
 */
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

export const operatorValueCheckV1Operations = {
  listValueCheckTargets: defineOperation({
    method: "get",
    versioning: { kind: "uri", prefix: "api", version: "1" },
    route: { resource: "operator", segments: ["value-check-targets"] },
    operationId: "listValueCheckTargets",
    implementationOwner: "server",
    summary: "확인 중인 업체와 재생 성적의 계산 상태(대기·계산 중·끝·실패)를 조회한다.",
    tags: ["운영자 확인 대상"],
    pathSchema: z.undefined(),
    querySchema: z.undefined(),
    bodySchema: z.undefined(),
    successResponses: {
      200: { description: "확인 대상 목록 조회 성공", schema: valueCheckTargetsV1ResponseSchema },
    },
    problemResponses: operatorProblems,
  }),
  addValueCheckTarget: defineOperation({
    method: "post",
    versioning: { kind: "uri", prefix: "api", version: "1" },
    route: { resource: "operator", segments: ["value-check-targets"] },
    operationId: "addValueCheckTarget",
    implementationOwner: "server",
    summary: "사업자번호로 업체 하나를 확인 대상으로 넣는다. 등록 사업자와 같은 규칙으로 업체 하나에 이어져야 하고,"
      + " 넣지 못하면 이유를 결과로 돌려준다.",
    tags: ["운영자 확인 대상"],
    pathSchema: z.undefined(),
    querySchema: z.undefined(),
    bodySchema: addValueCheckTargetCommandSchema,
    successResponses: {
      200: { description: "넣었거나 넣지 못한 이유", schema: valueCheckCommandResultSchema },
    },
    problemResponses: commandProblems,
  }),
  removeValueCheckTarget: defineOperation({
    method: "post",
    versioning: { kind: "uri", prefix: "api", version: "1" },
    route: { resource: "operator", segments: ["value-check-targets", pathParameter("valueCheckTargetId"), "removal"] },
    operationId: "removeValueCheckTarget",
    implementationOwner: "server",
    summary: "확인 대상 줄을 뺀다. 줄을 지우지 않고 뺀 사람과 시각을 남기며, 다음 성적 build부터 그 업체 줄이 빠진다.",
    tags: ["운영자 확인 대상"],
    pathSchema: valueCheckTargetPathSchema,
    querySchema: z.undefined(),
    bodySchema: z.undefined(),
    successResponses: {
      200: { description: "뺐거나 빼지 못한 이유", schema: valueCheckCommandResultSchema },
    },
    problemResponses: commandProblems,
  }),
  getValueCheckScore: defineOperation({
    method: "get",
    versioning: { kind: "uri", prefix: "api", version: "1" },
    route: { resource: "operator", segments: ["value-check-targets", pathParameter("valueCheckTargetId"), "score"] },
    operationId: "getValueCheckScore",
    implementationOwner: "server",
    summary: "확인 대상 업체의 활성 재생 성적을 달별 숫자와 결론 표지·영업 준비 판정으로 조회한다. `include=models`면 모델별 줄과 이번 달 선정, 선정 모델 기준 판정을 함께 싣는다."
      + " 아직 성적이 없으면 없음을 결과로 돌려준다.",
    tags: ["운영자 확인 대상"],
    pathSchema: valueCheckTargetPathSchema,
    querySchema: valueCheckScoreQuerySchema,
    bodySchema: z.undefined(),
    successResponses: {
      200: { description: "성적 조회 성공(성적이 아직 없으면 none)", schema: valueCheckScoreV1ResponseSchema },
    },
    problemResponses: { ...operatorProblems, 400: { description: "확인 대상 번호 형식 오류", schema: problemDetailsSchema } },
  }),
} as const;

export const operatorValueCheckV1OperationRegistry = createOperationRegistry([
  operatorValueCheckV1Operations.listValueCheckTargets,
  operatorValueCheckV1Operations.addValueCheckTarget,
  operatorValueCheckV1Operations.removeValueCheckTarget,
  operatorValueCheckV1Operations.getValueCheckScore,
] as const);

export type ValueCheckTargetsV1Response = z.infer<typeof valueCheckTargetsV1ResponseSchema>;
