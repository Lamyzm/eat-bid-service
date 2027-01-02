/** @module 책임: v1 운영자 체험 계정 찾기와 그 계정에 사업자번호 넣기 operation의 semantic route와 상태별 schema를 소유한다(ADR 0159 결정 7). */
import { z } from "zod";

import { businessNumberInputSchema } from "../../../atoms/business-number";
import { positiveBigintTextSchema } from "../../../atoms/identifier";
import { problemDetailsSchema, unauthenticatedProblemResponse } from "../../../common/problem-details";
import { createOperationRegistry, defineOperation, pathParameter } from "../../operation";

/** 아직 만들지 않았으면 null이다. 체험 계정은 고객 목록에 나오지 않아, 운영자는 이 번호로 그 계정의 화면을 연다. */
const operatorTrialAccountV1ResponseSchema = z.strictObject({
  workspaceId: positiveBigintTextSchema.nullable(),
}).meta({ id: "OperatorTrialAccountV1Response" });

const addOperatorTrialBusinessCommandSchema = z.strictObject({
  businessNumber: businessNumberInputSchema,
}).meta({ id: "AddOperatorTrialBusinessCommand" });

/** 이미 넣은 번호와 가득 찬 계정은 고칠 수 있는 답이라 성공 응답의 갈래로 준다. 화면이 둘을 다른 글로 알린다. */
const addOperatorTrialBusinessV1ResponseSchema = z.strictObject({
  kind: z.enum(["added", "already-added", "full"]),
}).meta({ id: "AddOperatorTrialBusinessV1Response" });

const operatorProblems = {
  ...unauthenticatedProblemResponse,
  403: { description: "신뢰하지 않는 Origin 또는 운영자 권한 없음", schema: problemDetailsSchema },
  500: { description: "예상하지 못한 서버 결함", schema: problemDetailsSchema },
  503: { description: "데이터베이스 또는 인증 의존성을 사용할 수 없음", schema: problemDetailsSchema },
} as const;

const versioning = { kind: "uri", prefix: "api", version: "1" } as const;
const tags = ["운영자 체험 계정"];

export const operatorTrialAccountV1Operations = {
  getOperatorTrialAccount: defineOperation({
    method: "get",
    versioning,
    route: { resource: "operator", segments: ["trial-account"] },
    operationId: "getOperatorTrialAccount",
    implementationOwner: "server",
    summary: "고객과 같은 화면을 점검하는 체험 계정의 번호를 조회한다. 만들지 않았으면 null이다.",
    tags,
    pathSchema: z.undefined(),
    querySchema: z.undefined(),
    bodySchema: z.undefined(),
    successResponses: {
      200: { description: "체험 계정 조회 성공", schema: operatorTrialAccountV1ResponseSchema },
    },
    problemResponses: operatorProblems,
  }),
  // 고객의 번호는 고객이 직접 넣는다. 운영자가 대신 넣는 것은 체험 계정뿐이다.
  addOperatorTrialBusiness: defineOperation({
    method: "post",
    versioning,
    route: { resource: "operator", segments: ["customers", pathParameter("workspaceId"), "businesses"] },
    operationId: "addOperatorTrialBusiness",
    implementationOwner: "server",
    summary: "운영자가 체험 계정에 사업자번호 하나를 넣는다. 고객 계정에는 넣지 않고 404로 답한다.",
    tags,
    pathSchema: z.strictObject({ workspaceId: positiveBigintTextSchema }),
    querySchema: z.undefined(),
    bodySchema: addOperatorTrialBusinessCommandSchema,
    successResponses: {
      200: { description: "넣은 결과", schema: addOperatorTrialBusinessV1ResponseSchema },
    },
    problemResponses: {
      ...operatorProblems,
      400: { description: "사업자등록번호 형식 오류", schema: problemDetailsSchema },
      404: { description: "체험 계정이 아니거나 계정이 없음", schema: problemDetailsSchema },
    },
  }),
} as const;

export const operatorTrialAccountV1OperationRegistry = createOperationRegistry([
  operatorTrialAccountV1Operations.getOperatorTrialAccount,
  operatorTrialAccountV1Operations.addOperatorTrialBusiness,
] as const);

export type OperatorTrialAccountV1Response = z.infer<typeof operatorTrialAccountV1ResponseSchema>;
export type AddOperatorTrialBusinessCommandInput = z.output<typeof addOperatorTrialBusinessCommandSchema>;
export type AddOperatorTrialBusinessV1Response = z.infer<typeof addOperatorTrialBusinessV1ResponseSchema>;
