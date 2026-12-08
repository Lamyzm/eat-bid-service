/**
 * @module 책임: 사람 로그인 없이 읽기만 하는 기계 토큰(`Authorization: Bearer ebm_…`)의 꼴·해시와, 그 토큰을 받는 operation 표시,
 * 토큰을 principal로 해소하는 읽기 port를 정의한다(#358, ADR 0088).
 *
 * 기계 토큰은 배포 뒤 확인(post-deploy-check)이 로그인한 화면의 조회 시간을 재려고 있다. 그래서 받는 곳을 operation마다
 * 코드로 표시하고(`@MachineReadable()`), 표시가 없는 operation과 GET 아닌 요청은 토큰이 유효해도 403이다. 범위를 DB 열로 두지
 * 않는 이유는 `packages/db`의 `machine-credentials.ts`가 적는다.
 */
import { createHash } from "node:crypto";
import { SetMetadata } from "@nestjs/common";
import type { Temporal } from "@eatbid/domain";

import type { ResolvedPrincipal } from "./principal-reader";

/** `ebm_` + base64url 32바이트(43자). 접두어는 비밀 검사 도구가 새어 나간 토큰을 알아보게 하고, 쿠키 세션과 헷갈리지 않게 한다. */
export const MACHINE_TOKEN_PATTERN = /^ebm_[A-Za-z0-9_-]{43}$/u;
const BEARER_PREFIX = "bearer ";

export const MACHINE_READABLE = Symbol("eatbid.machineReadable");

/** 기계 토큰을 받는 operation에 붙인다. GET 장부처럼 상태를 바꾸지 않고 같은 workspace 범위만 읽는 handler에만 쓴다. */
export const MachineReadable = (): MethodDecorator & ClassDecorator => SetMetadata(MACHINE_READABLE, true);

export type MachineBearer =
  | { readonly kind: "absent" }
  | { readonly kind: "malformed" }
  | { readonly kind: "token"; readonly tokenSha256: string };

/**
 * Authorization 헤더에서 기계 토큰을 읽는다. `ebm_`로 시작하지 않는 Authorization은 기계 토큰이 아니므로 "absent"다 — 쿠키
 * 세션 판정이 그대로 이어진다. `ebm_`로 시작하지만 꼴이 틀리면 "malformed"로 따로 낸다. 잘린 토큰을 쿠키 판정으로 흘려보내면
 * 401 원인이 흐려진다.
 */
export function readMachineBearer(authorization: string | undefined): MachineBearer {
  if (authorization === undefined || !authorization.toLowerCase().startsWith(BEARER_PREFIX)) return { kind: "absent" };
  const token = authorization.slice(BEARER_PREFIX.length).trim();
  if (!token.startsWith("ebm_")) return { kind: "absent" };
  if (!MACHINE_TOKEN_PATTERN.test(token)) return { kind: "malformed" };
  return { kind: "token", tokenSha256: machineTokenSha256(token) };
}

/** 저장과 조회가 같은 해시를 쓰게 한 곳에 둔다. 발급 스크립트(`tools/ops/machine-credential.mjs`)도 같은 sha256 hex를 쓴다. */
export function machineTokenSha256(token: string): string {
  return createHash("sha256").update(token, "utf8").digest("hex");
}

export interface MachineCredentialReader {
  /** 만료 전이고 회수되지 않은 토큰이면 그 principal과 기본 workspace를, 아니면 `null`을 낸다. */
  findActive(tokenSha256: string, at: Temporal.Instant): Promise<ResolvedPrincipal | null>;
}
