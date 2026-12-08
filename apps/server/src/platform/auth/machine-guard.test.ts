import { describe, expect, test } from "bun:test";
import {
  ForbiddenException,
  ServiceUnavailableException,
  UnauthorizedException,
  type ExecutionContext,
} from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import { fixedClock, Temporal } from "@eatbid/domain";

import { signedInSessionAuthenticator } from "../../../fixtures/session-authenticator.fixture";
import { MachineReadable, machineTokenSha256, readMachineBearer, type MachineCredentialReader } from "./machine-credential";
import type { PrincipalReader, ResolvedPrincipal } from "./principal-reader";
import { type MachineGate, OperatorGuard, PrincipalGuard, ProviderSessionGuard, readAuthenticatedSubject, readResolvedPrincipal } from "./session.guard";

const TOKEN = `ebm_${"A".repeat(43)}`;
const NOW = Temporal.Instant.from("2026-12-09T00:00:00Z");
const machinePrincipal: ResolvedPrincipal = {
  principalId: 90n,
  workspace: { workspaceId: 91n, name: "배포 확인", role: "owner" },
};
const personPrincipal: ResolvedPrincipal = {
  principalId: 7n,
  workspace: { workspaceId: 11n, name: "내 워크스페이스", role: "owner" },
};

class LedgerProbe {
  @MachineReadable()
  ledger(): void {}

  session(): void {}
}

function contextOf(request: object, handler: keyof LedgerProbe): ExecutionContext {
  return {
    switchToHttp: () => ({ getRequest: () => request }),
    getHandler: () => LedgerProbe.prototype[handler],
    getClass: () => LedgerProbe,
  } as unknown as ExecutionContext;
}

function gateOf(findActive: MachineCredentialReader["findActive"]): MachineGate & { readonly calls: string[] } {
  const calls: string[] = [];
  return {
    calls,
    reader: {
      findActive: (hash, at) => {
        calls.push(`${hash}@${at.toString()}`);
        return findActive(hash, at);
      },
    },
    reflector: new Reflector(),
    clock: fixedClock(NOW),
  };
}

const personReader: PrincipalReader = { findBySubject: () => Promise.resolve(personPrincipal) };
const bearer = (method: string, token = TOKEN) => ({ method, headers: { authorization: `Bearer ${token}` } });

async function failureOf(work: Promise<unknown>): Promise<unknown> {
  return work.then(() => undefined, (error: unknown) => error);
}

describe("기계 토큰 판정(ADR 0088)", () => {
  test("ebm_ 접두어가 없는 Authorization은 기계 토큰이 아니고, 잘린 ebm_ 토큰은 따로 구분한다", () => {
    expect(readMachineBearer(undefined)).toEqual({ kind: "absent" });
    expect(readMachineBearer("Bearer something-else")).toEqual({ kind: "absent" });
    expect(readMachineBearer("Basic ebm_x")).toEqual({ kind: "absent" });
    expect(readMachineBearer("Bearer ebm_short")).toEqual({ kind: "malformed" });
    expect(readMachineBearer(`bearer ${TOKEN}`)).toEqual({ kind: "token", tokenSha256: machineTokenSha256(TOKEN) });
    expect(machineTokenSha256(TOKEN)).toMatch(/^[0-9a-f]{64}$/u);
  });

  test("표시된 GET은 토큰 해시와 지금 시각으로 principal을 찾고, 사람 세션 정보는 싣지 않는다", async () => {
    const gate = gateOf(() => Promise.resolve(machinePrincipal));
    const request = bearer("GET");
    const guard = new PrincipalGuard(signedInSessionAuthenticator, personReader, gate);

    await expect(guard.canActivate(contextOf(request, "ledger"))).resolves.toBe(true);
    expect(readResolvedPrincipal(request)).toBe(machinePrincipal);
    expect(gate.calls).toEqual([`${machineTokenSha256(TOKEN)}@${NOW.toString()}`]);
    // 쿠키 세션이 함께 있어도 기계로만 판정한다. 사람 세션을 읽는 handler는 기계 요청에서 401이다.
    expect(() => readAuthenticatedSubject(request)).toThrow(UnauthorizedException);
  });

  test("표시 없는 operation과 GET·HEAD 아닌 요청은 토큰을 조회하기 전에 403이다", async () => {
    const gate = gateOf(() => Promise.resolve(machinePrincipal));
    const guard = new PrincipalGuard(signedInSessionAuthenticator, personReader, gate);

    expect(await failureOf(guard.canActivate(contextOf(bearer("GET"), "session")))).toBeInstanceOf(ForbiddenException);
    expect(await failureOf(guard.canActivate(contextOf(bearer("POST"), "ledger")))).toBeInstanceOf(ForbiddenException);
    expect(await failureOf(guard.canActivate(contextOf(bearer("DELETE"), "ledger")))).toBeInstanceOf(ForbiddenException);
    expect(gate.calls).toEqual([]);
  });

  test("만료·회수·없는 토큰과 잘린 토큰은 401, 조회 장애는 원인을 실은 503이다", async () => {
    const missing = new PrincipalGuard(signedInSessionAuthenticator, personReader, gateOf(() => Promise.resolve(null)));
    expect(await failureOf(missing.canActivate(contextOf(bearer("GET"), "ledger")))).toBeInstanceOf(UnauthorizedException);
    expect(await failureOf(missing.canActivate(contextOf(bearer("GET", "ebm_cut"), "ledger")))).toBeInstanceOf(UnauthorizedException);

    const cause = new Error("connection reset");
    const broken = new PrincipalGuard(signedInSessionAuthenticator, personReader, gateOf(() => Promise.reject(cause)));
    const failure = await failureOf(broken.canActivate(contextOf(bearer("GET"), "ledger")));
    expect(failure).toBeInstanceOf(ServiceUnavailableException);
    expect((failure as ServiceUnavailableException).cause).toBe(cause);
  });

  test("기계 토큰은 운영자 guard와 초기화 guard에서 403이다 — 쿠키가 함께 실려도 사람 권한으로 넘어가지 않는다", async () => {
    const operator = new OperatorGuard(signedInSessionAuthenticator, personReader, { hasActiveGrant: () => Promise.resolve(true) });
    expect(await failureOf(operator.canActivate(contextOf(bearer("GET"), "ledger")))).toBeInstanceOf(ForbiddenException);

    const initialization = new ProviderSessionGuard(signedInSessionAuthenticator);
    expect(await failureOf(initialization.canActivate(contextOf(bearer("POST"), "ledger")))).toBeInstanceOf(ForbiddenException);
  });
});
