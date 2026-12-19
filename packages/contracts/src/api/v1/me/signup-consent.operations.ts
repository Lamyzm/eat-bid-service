/**
 * @module 책임: 가입 때 받는 이용약관 동의·광고성 정보 수신 동의의 입력 꼴과, 수신 동의 조회·교체·첫 화면 한 번 operation의
 * semantic route와 상태별 schema를 소유한다(PDR-0025 결정 4·7, 01장 §1.2, #1090).
 */
import { z } from "zod";

import { kstDateTextSchema } from "../../../atoms/calendar";
import { instantTextSchema } from "../../../atoms/instant";
import { problemDetailsSchema, unauthenticatedProblemResponse } from "../../../common/problem-details";
import { createOperationRegistry, defineOperation } from "../../operation";

/**
 * 지금 시행 중인 이용약관의 판이다. 판은 시행일 하나로 가린다. 서버는 이 값과 다른 판의 동의를 받지 않고, 화면의 `/terms` 시행일도
 * 이 값을 읽어야 사용자가 본 판과 기록된 판이 하나가 된다. 약관을 바꿀 때는 이 값과 문안을 같은 변경에서 바꾼다(#680).
 */
export const currentTermsEffectiveDate = "2026-12-10" as const;

/** 사용자가 읽고 동의한 약관의 시행일이다. 지금 판과 다르면 서버가 409로 돌려보내 새 판을 읽게 한다. */
export const termsConsentInputSchema = z.strictObject({
  effectiveDate: kstDateTextSchema,
}).meta({ id: "TermsConsentInput" });

/**
 * 계정 만들기 요청 본문이다. 옛 화면은 본문 없이 부르므로 본문 자체가 선택이다. 이미 만든 계정은 본문을 읽지 않는다 — 다시 부르는
 * 일은 복구 경로이고, 지금 고객에게 다시 동의를 받는 길은 약관 개정(#680) 때 정한다.
 * 광고성 정보 수신 동의는 따로 켜는 선택 칸이고 기본 꺼짐이다(PDR-0025 결정 4).
 */
export const accountInitializationCommandSchema = z.strictObject({
  termsConsent: termsConsentInputSchema.optional(),
  marketingConsent: z.boolean().optional(),
}).meta({ id: "AccountInitializationCommand" });

/** 받는 중인지와 마지막으로 켜거나 끈 시각이다. 한 번도 정하지 않았으면 받지 않는 중이고 시각은 null이다. */
const myMarketingConsentV1ResponseSchema = z.strictObject({
  granted: z.boolean(),
  changedAt: instantTextSchema.nullable(),
}).meta({ id: "MyMarketingConsentV1Response" });

const putMyMarketingConsentCommandSchema = z.strictObject({
  granted: z.boolean(),
}).meta({ id: "PutMyMarketingConsentCommand" });

/** 첫 화면을 본 시각이다. 아직 보지 않았으면 null이다. */
const myWelcomeV1ResponseSchema = z.strictObject({
  welcomedAt: instantTextSchema.nullable(),
}).meta({ id: "MyWelcomeV1Response" });

const myProblems = {
  ...unauthenticatedProblemResponse,
  403: { description: "신뢰하지 않는 Origin 또는 계정 초기화 미완료", schema: problemDetailsSchema },
  500: { description: "예상하지 못한 서버 결함", schema: problemDetailsSchema },
  503: { description: "데이터베이스 또는 인증 의존성을 사용할 수 없음", schema: problemDetailsSchema },
} as const;

/**
 * 동의와 첫 화면은 사람(principal) 한 명의 사실이다. 워크스페이스 owner가 아닌 구성원도 자기 것을 정하므로 owner 403이 없다.
 */
export const mySignupConsentV1Operations = {
  getMyMarketingConsent: defineOperation({
    method: "get",
    versioning: { kind: "uri", prefix: "api", version: "1" },
    route: { resource: "me", segments: ["marketing-consent"] },
    operationId: "getMyMarketingConsent",
    implementationOwner: "server",
    summary: "새 기능과 이용권 안내(광고성 정보)를 받는 중인지와 마지막으로 바꾼 시각을 조회한다.",
    tags: ["내 계정과 조건"],
    pathSchema: z.undefined(),
    querySchema: z.undefined(),
    bodySchema: z.undefined(),
    successResponses: {
      200: { description: "수신 동의 조회 성공", schema: myMarketingConsentV1ResponseSchema },
    },
    problemResponses: myProblems,
  }),
  putMyMarketingConsent: defineOperation({
    method: "put",
    versioning: { kind: "uri", prefix: "api", version: "1" },
    route: { resource: "me", segments: ["marketing-consent"] },
    operationId: "putMyMarketingConsent",
    implementationOwner: "server",
    summary: "광고성 정보 수신 동의를 켜거나 끈다. 지금 상태와 다를 때만 켠 기록·끈 기록이 하나 쌓인다.",
    tags: ["내 계정과 조건"],
    pathSchema: z.undefined(),
    querySchema: z.undefined(),
    bodySchema: putMyMarketingConsentCommandSchema,
    successResponses: {
      200: { description: "수신 동의 저장 성공", schema: myMarketingConsentV1ResponseSchema },
    },
    problemResponses: {
      400: { description: "명령 형식 오류", schema: problemDetailsSchema },
      ...myProblems,
    },
  }),
  getMyWelcome: defineOperation({
    method: "get",
    versioning: { kind: "uri", prefix: "api", version: "1" },
    route: { resource: "me", segments: ["welcome"] },
    operationId: "getMyWelcome",
    implementationOwner: "server",
    summary: "첫 화면을 이미 봤는지와 그 시각을 조회한다.",
    tags: ["내 계정과 조건"],
    pathSchema: z.undefined(),
    querySchema: z.undefined(),
    bodySchema: z.undefined(),
    successResponses: {
      200: { description: "첫 화면 기록 조회 성공", schema: myWelcomeV1ResponseSchema },
    },
    problemResponses: myProblems,
  }),
  markWelcomed: defineOperation({
    method: "post",
    versioning: { kind: "uri", prefix: "api", version: "1" },
    route: { resource: "me", segments: ["welcome"] },
    operationId: "markWelcomed",
    implementationOwner: "server",
    summary: "첫 화면을 봤다고 남긴다. 처음 본 시각만 남고 다시 불러도 바뀌지 않는다.",
    tags: ["내 계정과 조건"],
    pathSchema: z.undefined(),
    querySchema: z.undefined(),
    bodySchema: z.undefined(),
    successResponses: {
      204: { description: "첫 화면 기록 성공", schema: z.undefined() },
    },
    problemResponses: myProblems,
  }),
} as const;

export const mySignupConsentV1OperationRegistry = createOperationRegistry([
  mySignupConsentV1Operations.getMyMarketingConsent,
  mySignupConsentV1Operations.putMyMarketingConsent,
  mySignupConsentV1Operations.getMyWelcome,
  mySignupConsentV1Operations.markWelcomed,
] as const);

export { myMarketingConsentV1ResponseSchema, myWelcomeV1ResponseSchema, putMyMarketingConsentCommandSchema };

export type AccountInitializationCommand = z.infer<typeof accountInitializationCommandSchema>;
export type TermsConsentInput = z.infer<typeof termsConsentInputSchema>;
export type MyMarketingConsentV1Response = z.infer<typeof myMarketingConsentV1ResponseSchema>;
export type PutMyMarketingConsentCommand = z.infer<typeof putMyMarketingConsentCommandSchema>;
export type MyWelcomeV1Response = z.infer<typeof myWelcomeV1ResponseSchema>;
