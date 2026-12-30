/**
 * @module 책임: v1 고객이 읽는 운영자 연락처 조회와 내 계정 전화번호의 조회·교체 operation의 semantic route와 상태별 schema를 소유한다
 * (ADR 0089 결정 7, 사용자 결정 Q1·D, #401).
 */
import { z } from "zod";

import { phoneNumberTextSchema } from "../../../atoms/phone-number";
import { problemDetailsSchema, unauthenticatedProblemResponse } from "../../../common/problem-details";
import { operatorContactSchema } from "../../../values/contact-channel";
import { createOperationRegistry, defineOperation } from "../../operation";

/**
 * 고객 화면·확장이 `입금 확인 전`·만료·`연장 문의` 자리에 그릴 운영자 연락처다. 운영자 조회와 달리 바꾼 운영자·시각은 싣지 않는다 —
 * 고객에게 운영자 계정 번호를 보일 이유가 없다.
 */
const myOperatorContactV1ResponseSchema = z.strictObject({
  contact: operatorContactSchema,
}).meta({ id: "MyOperatorContactV1Response" });

/** 비어 있으면 null이다. 가입 정보를 필수로 받기 전에 만든 계정(ADR 0144)과 번호를 지운 계정이 비어 있다. */
const myContactPhoneV1ResponseSchema = z.strictObject({
  phoneNumber: phoneNumberTextSchema.nullable(),
}).meta({ id: "MyContactPhoneV1Response" });

/** null이면 지운다. 화면은 사람이 적은 표기를 `phoneNumberInputSchema`로 맞춘 뒤 보낸다. */
const putMyContactPhoneCommandSchema = z.strictObject({
  phoneNumber: phoneNumberTextSchema.nullable(),
}).meta({ id: "PutMyContactPhoneCommand" });

const myProblems = {
  ...unauthenticatedProblemResponse,
  403: { description: "신뢰하지 않는 Origin, 계정 초기화 미완료 또는 owner 권한 부족", schema: problemDetailsSchema },
  500: { description: "예상하지 못한 서버 결함", schema: problemDetailsSchema },
  503: { description: "데이터베이스 또는 인증 의존성을 사용할 수 없음", schema: problemDetailsSchema },
} as const;

export const myContactV1Operations = {
  getMyOperatorContact: defineOperation({
    method: "get",
    versioning: { kind: "uri", prefix: "api", version: "1" },
    route: { resource: "me", segments: ["operator-contact"] },
    operationId: "getMyOperatorContact",
    implementationOwner: "server",
    summary: "고객 화면에 보일 운영자 전화번호와 입금 계좌를 조회한다. 운영자가 넣지 않은 칸은 null이다.",
    tags: ["내 계정과 조건"],
    pathSchema: z.undefined(),
    querySchema: z.undefined(),
    bodySchema: z.undefined(),
    successResponses: {
      200: { description: "운영자 연락처 조회 성공", schema: myOperatorContactV1ResponseSchema },
    },
    problemResponses: myProblems,
  }),
  getMyContactPhone: defineOperation({
    method: "get",
    versioning: { kind: "uri", prefix: "api", version: "1" },
    route: { resource: "me", segments: ["contact-phone"] },
    operationId: "getMyContactPhone",
    implementationOwner: "server",
    summary: "내 계정에 남긴 전화번호를 조회한다. 넣지 않았으면 null이다.",
    tags: ["내 계정과 조건"],
    pathSchema: z.undefined(),
    querySchema: z.undefined(),
    bodySchema: z.undefined(),
    successResponses: {
      200: { description: "내 전화번호 조회 성공", schema: myContactPhoneV1ResponseSchema },
    },
    problemResponses: myProblems,
  }),
  putMyContactPhone: defineOperation({
    method: "put",
    versioning: { kind: "uri", prefix: "api", version: "1" },
    route: { resource: "me", segments: ["contact-phone"] },
    operationId: "putMyContactPhone",
    implementationOwner: "server",
    summary: "내 계정의 전화번호를 넣거나 바꾸고, null이면 지운다. owner만 바꿀 수 있다.",
    tags: ["내 계정과 조건"],
    pathSchema: z.undefined(),
    querySchema: z.undefined(),
    bodySchema: putMyContactPhoneCommandSchema,
    successResponses: {
      200: { description: "내 전화번호 저장 성공", schema: myContactPhoneV1ResponseSchema },
    },
    problemResponses: {
      400: { description: "명령 형식 오류(전화번호 꼴이 아님)", schema: problemDetailsSchema },
      ...myProblems,
    },
  }),
} as const;

export const myContactV1OperationRegistry = createOperationRegistry([
  myContactV1Operations.getMyOperatorContact,
  myContactV1Operations.getMyContactPhone,
  myContactV1Operations.putMyContactPhone,
] as const);

export { myContactPhoneV1ResponseSchema, myOperatorContactV1ResponseSchema, putMyContactPhoneCommandSchema };

export type MyOperatorContactV1Response = z.infer<typeof myOperatorContactV1ResponseSchema>;
export type MyContactPhoneV1Response = z.infer<typeof myContactPhoneV1ResponseSchema>;
export type PutMyContactPhoneCommand = z.infer<typeof putMyContactPhoneCommandSchema>;
