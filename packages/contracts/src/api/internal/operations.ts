/** @module 책임: 클러스터 안에서만 부르는 operation의 semantic route와 registry를 소유한다. */
import { z } from "zod";

import { problemDetailsSchema } from "../../common/problem-details";
import { createOperationRegistry, defineOperation } from "../operation";
import { revalidateWebCacheBodySchema } from "./revalidate-web-cache";

export const internalOperations = {
  revalidateWebCache: defineOperation({
    method: "post",
    // `/api` prefix는 Nest ingress 전용이고 operation 정의가 `/api` + web owner 조합을 거부한다.
    // 그래서 version 없는 neutral route를 쓰며, 그 경로를 ingress 규칙이 따로 막는다(ADR 0036-7).
    versioning: { kind: "neutral" },
    route: { resource: "internal", segments: ["cache", "revalidate"] },
    operationId: "revalidateWebCache",
    implementationOwner: "web",
    summary: "발행·mart 활성화 뒤 web 읽기 캐시의 의미 범위를 무효화한다",
    tags: ["내부 운영"],
    pathSchema: z.strictObject({}),
    querySchema: z.undefined(),
    bodySchema: revalidateWebCacheBodySchema,
    successResponses: {
      204: { description: "요청한 범위를 무효화함", schema: z.undefined() },
    },
    problemResponses: {
      400: { description: "본문이 계약에 맞지 않거나 무효화 범위가 비어 있음", schema: problemDetailsSchema },
      401: { description: "Bearer 토큰이 없거나 일치하지 않음", schema: problemDetailsSchema },
      500: { description: "무효화 토큰이 설정되지 않았거나 예상하지 못한 결함", schema: problemDetailsSchema },
    },
  }),
  issueSpeedProbeSession: defineOperation({
    method: "post",
    // `/api`로 시작하지 않아 바깥 요청이 서버에 닿지 않는다. Ingress는 `/api`만 서버로 보내고 나머지는 web으로 보낸다(ADR 0151).
    versioning: { kind: "neutral" },
    route: { resource: "internal", segments: ["speed-probe", "session"] },
    operationId: "issueSpeedProbeSession",
    implementationOwner: "server",
    summary: "화면 속도를 재는 점검 계정의 짧은 읽기 전용 세션을 쿠키로 내준다",
    tags: ["내부 운영"],
    pathSchema: z.strictObject({}),
    querySchema: z.undefined(),
    // 계정을 고르는 입력을 두지 않는다. 받는 순간 이 경로가 고객 계정의 세션도 만들 수 있게 된다.
    bodySchema: z.undefined(),
    successResponses: {
      204: { description: "세션 쿠키를 Set-Cookie로 내줌", schema: z.undefined() },
    },
    problemResponses: {
      401: { description: "Bearer 토큰이 없거나 일치하지 않음", schema: problemDetailsSchema },
      409: { description: "점검 계정이 없거나 세션을 내줄 수 없는 상태임", schema: problemDetailsSchema },
      404: { description: "점검 세션을 켜지 않은 배포임. 없는 경로와 구분되지 않음", schema: problemDetailsSchema },
      503: { description: "저장소에 닿지 못함", schema: problemDetailsSchema },
    },
  }),
} as const;

/**
 * 공개 OpenAPI를 모으는 `publicHttpOperationRegistry`와 일부러 분리한 registry다. 이 경로는 클러스터
 * 안에서만 부르는 표면이라 공개 계약 문서에 광고하지 않으며, Nest가 controller를 파생할 대상도
 * 아니다. 서버 것도 Origin을 보내지 않는 서버 간 요청이라 Nest 앞에서 받는다. web `route.ts` 금지 규칙의 예외는 손으로 적은 목록이 아니라 이 registry에서 파생한다.
 */
export const internalHttpOperationRegistry = createOperationRegistry([
  internalOperations.revalidateWebCache,
  internalOperations.issueSpeedProbeSession,
] as const);
