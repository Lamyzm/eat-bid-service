// 읽기 전용 세션이 공개 operation 전부에서 어떻게 막히고 어떻게 기록되는지를 실제 서버 조립 위에서 본다(ADR 0151). operation을 계약에서 돌리므로
// 새 쓰기 operation이나 운영자 operation이 생겨도 이 시험이 저절로 함께 본다.
import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { internalOperations, publicHttpOperationRegistry, sessionV1Operations, type PublicHttpOperation } from "@eatbid/contracts";
import { connect, type AddressInfo } from "node:net";
import request from "supertest";
import { testAuthSecret } from "../../fixtures/auth-session.fixture";
import { readOnlySessionAuthenticator, signedInSessionAuthenticator } from "../../fixtures/session-authenticator.fixture";
import { createApp } from "../bootstrap/create-app";
import type { AccountRepository } from "../modules/account/application/account-repository";
import type { ResolvedPrincipal } from "../platform/auth/principal-reader";
import type { SessionAuthenticator } from "../platform/auth/session-authenticator";
import { parseEnvironment } from "../platform/config/environment";

const origin = "http://localhost:3000";
const principal: ResolvedPrincipal = { principalId: 7n, workspace: { workspaceId: 11n, name: "점검", role: "owner" } };

type Server = Awaited<ReturnType<Awaited<ReturnType<typeof createApp>>["listen"]>>;
type LogRecord = Record<string, unknown>;

interface Running {
  readonly server: Server;
  readonly records: () => LogRecord[];
  readonly shutdown: () => Promise<unknown>;
}

async function serve(sessionAuthenticator: SessionAuthenticator, variables: Record<string, string> = {}): Promise<Running> {
  const lines: string[] = [];
  const runtime = await createApp({
    environment: parseEnvironment({
      NODE_ENV: "test", PORT: "0", CORS_ORIGINS: origin, DATABASE_URL: "postgres://eatbid_api:test-only@127.0.0.1:1/eatbid_test",
      ...variables,
    }),
    logWriter: (line) => { lines.push(line); },
    databaseReadiness: { isReady: () => true },
    accountRepository: { findPrincipalBySubject: async () => principal } as unknown as AccountRepository,
    // 운영자가 보내도 막히는지 본다.
    operatorGrantReader: { hasActiveGrant: async () => true },
    sessionAuthenticator,
  });
  return {
    server: await runtime.listen(0, "127.0.0.1"),
    records: () => lines.map((line) => JSON.parse(line) as LogRecord),
    shutdown: () => runtime.shutdown(),
  };
}

let probe: Running;
let customer: Running;

beforeAll(async () => {
  [probe, customer] = await Promise.all([serve(readOnlySessionAuthenticator), serve(signedInSessionAuthenticator)]);
});

afterAll(() => Promise.all([probe.shutdown(), customer.shutdown()]));

const operations = publicHttpOperationRegistry.filter((operation) => operation.implementationOwner === "server");
const writes = operations.filter((operation) => operation.method !== "get");

const idsOf = (targets: readonly PublicHttpOperation[]): string[] => targets.map((operation) => operation.operationId);

async function statusOf(server: Server, operation: PublicHttpOperation): Promise<number> {
  const response = await request(server)[operation.method](operation.openApiPath.replace(/\{\w+\}/g, "1")).set("origin", origin).send();
  return response.status;
}

/** 403으로 끝나지 않은 operation이다. */
async function notForbidden(server: Server, targets: readonly PublicHttpOperation[]): Promise<string[]> {
  const statuses = await Promise.all(targets.map((operation) => statusOf(server, operation)));
  return idsOf(targets.filter((_, index) => statuses[index] !== 403));
}

describe("읽기 전용 세션의 공개 operation", () => {
  test("읽기가 아닌 operation은 하나도 빠짐없이 403이다", async () => {
    expect(writes.length).toBeGreaterThan(20);

    expect(await notForbidden(probe.server, writes)).toEqual([]);
    // 같은 요청이 고객에게는 막히지 않아야 위의 403이 이 규칙에서 나온 것이다.
    expect(await notForbidden(customer.server, writes)).toEqual(idsOf(writes));
  });
});

describe("점검 세션을 내주는 경로", () => {
  const TOKEN = "speed-probe-token-".padEnd(40, "x");
  const { path } = internalOperations.issueSpeedProbeSession;
  const login = { BETTER_AUTH_SECRET: testAuthSecret, BETTER_AUTH_URL: origin, GOOGLE_CLIENT_ID: "client-id", GOOGLE_CLIENT_SECRET: "client-secret" };

  /** 주소를 적은 글자 그대로 보낸다. `fetch`·supertest와 bun의 `node:http`는 보내기 전에 `..`을 정리해 버린다. */
  function rawStatus(server: Server, target: string): Promise<number> {
    return new Promise((resolve, reject) => {
      const lines = [`POST ${target} HTTP/1.1`, "Host: 127.0.0.1", `Authorization: Bearer ${TOKEN}`, "Content-Length: 0", "Connection: close", "", ""];
      const socket = connect((server.address() as AddressInfo).port, "127.0.0.1", () => { socket.write(lines.join("\r\n")); });
      let received = "";
      socket.setEncoding("utf8").on("error", reject).on("data", (chunk: string) => {
        received += chunk;
        const status = /^HTTP\/1\.1 (\d{3})/.exec(received)?.[1];
        if (status === undefined) return;
        socket.destroy();
        resolve(Number(status));
      });
    });
  }

  test("적은 경로 하나로만 닿고, 정리하면 같아지는 다른 주소는 토큰이 맞아도 404다", async () => {
    const running = await serve(signedInSessionAuthenticator, { ...login, EATBID_SPEED_PROBE_TOKEN: TOKEN });
    try {
      // DB가 없는 서버라 토큰을 통과한 요청은 503으로 끝난다. 404가 아니면 경로에 닿은 것이다.
      expect(await rawStatus(running.server, path)).toBe(503);

      const variants = [`/api/..%2f${path.slice(1)}`, `/api/..%2F${path.slice(1)}`, `/api/%2e%2e${path}`, `/api/..${path}`, `/${path}`, `/api${path}`, `/api/v1${path}`];
      const statuses = await Promise.all(variants.map((target) => rawStatus(running.server, target)));
      expect(variants.map((target, index) => [target, statuses[index]])).toEqual(variants.map((target) => [target, 404]));
    } finally {
      await running.shutdown();
    }
  });

  test("토큰을 넣지 않은 서버에는 경로가 없다", async () => {
    const running = await serve(signedInSessionAuthenticator, login);
    try {
      expect(await rawStatus(running.server, path)).toBe(404);
    } finally {
      await running.shutdown();
    }
  });
});

describe("점검 요청의 완료 기록", () => {
  const completed = (running: Running): unknown[] => running.records()
    .filter((record) => String(record.event).endsWith("request_completed"))
    .filter((record) => record.requestId === "completion-check")
    .map((record) => [record.event, record.status]);

  test("고객 요청과 다른 이름으로 남아 고객의 속도를 셀 때 섞이지 않는다", async () => {
    const path = sessionV1Operations.getCurrentSession.buildPath({ path: undefined });
    for (const running of [probe, customer]) {
      expect((await request(running.server).get(path).set("x-request-id", "completion-check")).status).toBe(200);
    }

    expect(completed(probe)).toEqual([["probe_request_completed", 200]]);
    expect(completed(customer)).toEqual([["request_completed", 200]]);
  });
});
