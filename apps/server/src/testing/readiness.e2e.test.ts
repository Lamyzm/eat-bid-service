// docker 없이 Nest ingress만 세워 고객 준비 상태 조회의 guard·계약 경로·응답 schema·실패 변환을 실제 HTTP로 확인한다.
// 사실 읽기는 주입한 메모리 port이며 SQL은 readiness.integration 시험이 실제 PostgreSQL로 고정한다.
import { describe, expect, test } from "bun:test";
import type { Server } from "node:http";
import request from "supertest";
import { myReadinessV1Operations } from "@eatbid/contracts";
import { Temporal } from "@eatbid/domain";

import { createApp } from "../bootstrap/create-app";
import { parseEnvironment } from "../platform/config/environment";
import type { AccountRepository } from "../modules/account/application/account-repository";
import type { ReadinessFacts, ReadinessReader } from "../modules/account/application/readiness-reader";
import { anonymousSessionAuthenticator, signedInSessionAuthenticator } from "../../fixtures/session-authenticator.fixture";

const environment = parseEnvironment({
  NODE_ENV: "test",
  PORT: "0",
  DATABASE_URL: "postgres://eatbid_api:test-only@127.0.0.1:1/eatbid_test",
});

// KST 2026-12-11 12:00이다.
const NOW = Temporal.Instant.from("2026-12-11T03:00:00Z");
const kstMidnight = (date: string) => Temporal.PlainDate.from(date).toZonedDateTime({ timeZone: "Asia/Seoul" }).toInstant();

const accountRepository = {
  findPrincipalBySubject: async () => ({ principalId: 11n, workspace: { workspaceId: 7n, name: "내 워크스페이스", role: "member" } }),
} as unknown as AccountRepository;

function reader(facts: ReadinessFacts, asked: bigint[] = []): ReadinessReader {
  return { read: async (workspaceId) => { asked.push(workspaceId); return facts; } };
}

async function withServer(
  options: { readonly readinessReader: ReadinessReader; readonly signedIn?: boolean },
  run: (server: Server) => Promise<void>,
): Promise<void> {
  const runtime = await createApp({
    environment,
    logWriter: () => undefined,
    databaseReadiness: { isReady: () => true },
    accountRepository,
    readinessReader: options.readinessReader,
    clock: { now: () => NOW },
    sessionAuthenticator: options.signedIn === false ? anonymousSessionAuthenticator : signedInSessionAuthenticator,
  });
  const server = await runtime.listen(0, "127.0.0.1");
  try {
    await run(server);
  } finally {
    await runtime.shutdown();
  }
}

const path = myReadinessV1Operations.getMyReadiness.buildPath({ path: undefined });

describe("고객 준비 상태 HTTP 경계", () => {
  test("자기 계정의 사업장별 첫 eaT 관측과 이용 중 이용권을 계약 꼴로 돌려준다", async () => {
    const asked: bigint[] = [];
    const facts: ReadinessFacts = {
      businesses: [
        { registeredBusinessId: 31n, firstEatObservedAt: Temporal.Instant.from("2026-12-10T01:02:03Z") },
        { registeredBusinessId: 32n, firstEatObservedAt: null },
      ],
      passes: [{ startsAt: kstMidnight("2026-12-01"), endsAt: kstMidnight("2026-12-15") }],
    };
    await withServer({ readinessReader: reader(facts, asked) }, async (server) => {
      const response = await request(server).get(path);
      expect(response.status).toBe(200);
      expect(response.body).toEqual({
        businesses: [
          { businessId: "31", firstEatObservedAt: "2026-12-10T01:02:03Z" },
          { businessId: "32", firstEatObservedAt: null },
        ],
        pass: { state: "active", expiresOn: "2026-12-14", endingSoon: true },
      });
    });
    expect(asked).toEqual([7n]);
  });

  test("이용권이 없는 고객도 읽는다 — 이용권 guard가 없다", async () => {
    await withServer({ readinessReader: reader({ businesses: [], passes: [] }) }, async (server) => {
      const response = await request(server).get(path);
      expect(response.status).toBe(200);
      expect(response.body).toEqual({ businesses: [], pass: { state: "none" } });
    });
  });

  test("끝난 이용권은 만료와 마지막 만료일이다", async () => {
    const facts = { businesses: [], passes: [{ startsAt: kstMidnight("2026-11-01"), endsAt: kstMidnight("2026-12-01") }] };
    await withServer({ readinessReader: reader(facts) }, async (server) => {
      expect((await request(server).get(path)).body.pass).toEqual({ state: "ended", expiresOn: "2026-11-30" });
    });
  });

  test("읽기 실패는 지어낸 기본값이 아니라 503이다", async () => {
    const failing: ReadinessReader = { read: async () => { throw new Error("connection reset"); } };
    await withServer({ readinessReader: failing }, async (server) => {
      const response = await request(server).get(path);
      expect(response.status).toBe(503);
      expect(response.body.code).toBe("DEPENDENCY_UNAVAILABLE");
      expect(response.body.businesses).toBeUndefined();
    });
  });

  test("로그인하지 않으면 401이고 사실을 읽지 않는다", async () => {
    const asked: bigint[] = [];
    await withServer({ readinessReader: reader({ businesses: [], passes: [] }, asked), signedIn: false }, async (server) => {
      expect((await request(server).get(path)).status).toBe(401);
    });
    expect(asked).toEqual([]);
  });
});
