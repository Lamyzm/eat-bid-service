/** @module 책임: v1 운영자 연락처·입금 계좌 설정의 조회·통째 교체 operation의 semantic route와 상태별 schema를 소유한다(ADR 0089 결정 7, #401). */
import { z } from "zod";

import { positiveBigintTextSchema } from "../../../atoms/identifier";
import { instantTextSchema } from "../../../atoms/instant";
import { problemDetailsSchema, unauthenticatedProblemResponse } from "../../../common/problem-details";
import { bankAccountSchema, operatorContactSchema } from "../../../values/contact-channel";
import { phoneNumberTextSchema } from "../../../atoms/phone-number";
import { createOperationRegistry, defineOperation } from "../../operation";

/** 아직 한 번도 넣지 않았으면 `updatedAt`·`updatedByPrincipalId`가 null이고 두 칸도 null이다. */
const operatorContactSettingV1ResponseSchema = z.strictObject({
  contact: operatorContactSchema,
  updatedAt: instantTextSchema.nullable(),
  updatedByPrincipalId: positiveBigintTextSchema.nullable(),
}).meta({ id: "OperatorContactSettingV1Response" });

/**
 * 부분 갱신을 두지 않는다. 화면이 연락처와 계좌를 한 번에 저장하므로 둘이 같은 시점의 값이어야 하고, 칸을 비워 저장하면 null이
 * 그 칸을 지운다. 응답 값 `OperatorContact`와 같은 꼴이지만 명령은 따로 선언한다 — 명령과 응답을 서로 잇지 않는다(AGENTS 16).
 */
const putOperatorContactSettingCommandSchema = z.strictObject({
  phoneNumber: phoneNumberTextSchema.nullable(),
  bankAccount: bankAccountSchema.nullable(),
}).meta({ id: "PutOperatorContactSettingCommand" });

/** 운영자 권한(`app.operator_grant`)이 있어야 한다. 계좌는 고객 모두에게 보이므로 손님이 바꾸면 돈이 다른 곳으로 간다. */
const operatorProblems = {
  ...unauthenticatedProblemResponse,
  403: { description: "신뢰하지 않는 Origin 또는 운영자 권한 없음", schema: problemDetailsSchema },
  500: { description: "예상하지 못한 서버 결함", schema: problemDetailsSchema },
  503: { description: "데이터베이스 또는 인증 의존성을 사용할 수 없음", schema: problemDetailsSchema },
} as const;

export const operatorContactSettingV1Operations = {
  getOperatorContactSetting: defineOperation({
    method: "get",
    versioning: { kind: "uri", prefix: "api", version: "1" },
    route: { resource: "operator", segments: ["contact-setting"] },
    operationId: "getOperatorContactSetting",
    implementationOwner: "server",
    summary: "고객에게 보일 운영자 전화번호와 입금 계좌, 마지막으로 바꾼 시각·운영자를 조회한다.",
    tags: ["운영 설정"],
    pathSchema: z.undefined(),
    querySchema: z.undefined(),
    bodySchema: z.undefined(),
    successResponses: {
      200: { description: "운영 설정 조회 성공", schema: operatorContactSettingV1ResponseSchema },
    },
    problemResponses: operatorProblems,
  }),
  putOperatorContactSetting: defineOperation({
    method: "put",
    versioning: { kind: "uri", prefix: "api", version: "1" },
    route: { resource: "operator", segments: ["contact-setting"] },
    operationId: "putOperatorContactSetting",
    implementationOwner: "server",
    summary: "고객에게 보일 운영자 전화번호와 입금 계좌를 통째로 바꾼다. null인 칸은 비운다.",
    tags: ["운영 설정"],
    pathSchema: z.undefined(),
    querySchema: z.undefined(),
    bodySchema: putOperatorContactSettingCommandSchema,
    successResponses: {
      200: { description: "운영 설정 저장 성공", schema: operatorContactSettingV1ResponseSchema },
    },
    problemResponses: {
      400: { description: "명령 형식 오류(전화번호 꼴이 아니거나 계좌 칸 일부만 있음)", schema: problemDetailsSchema },
      ...operatorProblems,
    },
  }),
} as const;

export const operatorContactSettingV1OperationRegistry = createOperationRegistry([
  operatorContactSettingV1Operations.getOperatorContactSetting,
  operatorContactSettingV1Operations.putOperatorContactSetting,
] as const);

export { operatorContactSettingV1ResponseSchema, putOperatorContactSettingCommandSchema };

export type OperatorContactSettingV1Response = z.infer<typeof operatorContactSettingV1ResponseSchema>;
export type PutOperatorContactSettingCommand = z.infer<typeof putOperatorContactSettingCommandSchema>;
