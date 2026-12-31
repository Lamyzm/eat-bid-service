// 읽기 전용 세션이 공개 operation 전부에서 어떻게 막히고 어떻게 기록되는지를 실제 서버 조립 위에서 본다(ADR 0151). operation을 계약에서 돌리므로
// 새 쓰기 operation이나 운영자 operation이 생겨도 이 시험이 저절로 함께 본다.
import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { publicHttpOperationRegistry, sessionV1Operations, type PublicHttpOperation } from "@eatbid/contracts";
import request from "supertest";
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

async function serve(sessionAuthenticator: SessionAuthenticator): Promise<Running> {
  const lines: string[] = [];
  const runtime = await createApp({
    environment: parseEnvironment({
      NODE_ENV: "test", PORT: "0", CORS_ORIGINS: origin, DATABASE_URL: "postgres://eatbid_api:test-only@127.0.0.1:1/eatbid_test",
    }),
    logWriter: (line) => { lines.push(line); },
    databaseReadiness: { isReady: () => true },
    accountRepository: { findPrincipalBySubject: async () => principal } as unknown as AccountRepository,
    // 권한 줄이 붙어 있어도 막히는지 본다.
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
const operatorReads = operations.filter((operation) => operation.method === "get" && operation.openApiPath.includes("/operator/"));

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

  test("운영자 operation은 권한이 붙어 있어도 읽기까지 403이다", async () => {
    expect(operatorReads.length).toBeGreaterThan(5);

    // 같은 권한의 고객 세션이 통과하는 것은 guard 시험이 본다. 여기서 물으면 없는 DB의 연결 실패를 기다린다.
    expect(await notForbidden(probe.server, operatorReads)).toEqual([]);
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
