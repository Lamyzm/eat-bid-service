// docker 없이 Nest ingress만 세워 운영자 고객 조회의 guard·계약 경로·입력 검증·장애 응답을 실제 HTTP로 확인한다.
// 거르기·정렬·이름 규칙은 DB 통합 시험(operator-customer.integration)이 진다.
import { describe, expect, test } from "bun:test";
import type { Server } from "node:http";
import request from "supertest";
import { operatorCustomerV1Operations } from "@eatbid/contracts";
import { Temporal } from "@eatbid/domain";

import { createApp } from "../bootstrap/create-app";
import { parseEnvironment } from "../platform/config/environment";
import type { AccountRepository } from "../modules/account/application/account-repository";
import type { OperatorCustomerReader } from "../modules/account/application/operator-customer-reader";
import type { OperatorGrantReader } from "../platform/auth/operator-grant-reader";
import { signedInSessionAuthenticator } from "../../fixtures/session-authenticator.fixture";

const environment = parseEnvironment({
  NODE_ENV: "test",
  PORT: "0",
  DATABASE_URL: "postgres://eatbid_api:test-only@127.0.0.1:1/eatbid_test",
});

const accountRepository = {
  findPrincipalBySubject: async () => ({
    principalId: 11n,
    workspace: { workspaceId: 7n, name: "내 워크스페이스", role: "owner" as const },
  }),
} as unknown as AccountRepository;

/** 부르면 기록만 한다. 고객 4 하나만 있고 사업장·이용권이 없다. */
function countingReader(calls: string[], options: { readonly failing?: boolean } = {}): OperatorCustomerReader {
  const fail = () => {
    if (options.failing === true) throw new Error("db down");
  };
  return {
    findPage: async (filter) => {
      calls.push(`page:${filter.state}:${filter.sort}:${filter.offset}:${filter.query?.text ?? ""}`);
      fail();
      return { rows: [], histories: new Map(), total: 0, counts: { all: 0, new: 0, active: 0, ending: 0, expired: 0, noValue: 0 } };
    },
    findOne: async (workspaceId) => {
      calls.push("one");
      fail();
      return workspaceId === 4n
        ? {
          workspaceId,
          operatorName: null,
          createdAt: Temporal.Instant.from("2026-12-08T00:00:00Z"),
          members: [{ email: "grandpa@example.com", joinedAt: Temporal.Instant.from("2026-12-08T00:00:00Z") }],
          businesses: [],
          history: { workspaceId, passes: [], events: [] },
        }
        : null;
    },
    rename: async (workspaceId) => {
      calls.push("rename");
      fail();
      return workspaceId === 4n;
    },
  };
}

async function withServer(
  options: { readonly grants: OperatorGrantReader; readonly reader: OperatorCustomerReader },
  run: (server: Server) => Promise<void>,
): Promise<void> {
  const runtime = await createApp({
    environment,
    logWriter: () => undefined,
    databaseReadiness: { isReady: () => true },
    accountRepository,
    operatorGrantReader: options.grants,
    operatorCustomerReader: options.reader,
    sessionAuthenticator: signedInSessionAuthenticator,
  });
  const server = await runtime.listen(0, "127.0.0.1");
  try {
    await run(server);
  } finally {
    await runtime.shutdown();
  }
}

const origin = "http://localhost:3000";
const operations = operatorCustomerV1Operations;
// 목록 조건은 기본값이 있어 비운 조건으로 만든 주소에도 기본 조건이 붙는다. 시험은 조건 없는 주소로도 부른다.
const listPath = "/api/v1/operator/customers";
const customerPath = (workspaceId: string) => operations.getOperatorCustomer.buildPath({ path: { workspaceId } });
const granted: OperatorGrantReader = { hasActiveGrant: async () => true };

describe("운영자 고객 조회 HTTP 경계", () => {
  test("계약이 정한 경로에 선다", () => {
    expect(operations.listOperatorCustomers.buildPath({ path: undefined, query: {} }).startsWith(`${listPath}?`)).toBe(true);
    expect(customerPath("4")).toBe("/api/v1/operator/customers/4");
    expect(operations.renameOperatorCustomer.buildPath({ path: { workspaceId: "4" } })).toBe("/api/v1/operator/customers/4/name");
  });

  test("운영자 권한이 없으면 목록·한 명·이름 바꾸기 모두 403이고 저장소를 부르지 않는다", async () => {
    const calls: string[] = [];
    await withServer({ grants: { hasActiveGrant: async () => false }, reader: countingReader(calls) }, async (server) => {
      expect((await request(server).get(listPath)).status).toBe(403);
      expect((await request(server).get(customerPath("4"))).status).toBe(403);
      expect((await request(server).put(`${customerPath("4")}/name`).set("origin", origin).send({ name: "청솔" })).status).toBe(403);
    });
    expect(calls).toEqual([]);
  });

  test("운영자는 기본 조건으로 첫 쪽을 받고, 계약 밖 조건은 400이다", async () => {
    const calls: string[] = [];
    await withServer({ grants: granted, reader: countingReader(calls) }, async (server) => {
      const first = await request(server).get(listPath);
      expect(first.status).toBe(200);
      expect(first.body).toMatchObject({ items: [], total: 0, page: 1, pageSize: 50 });
      expect((await request(server).get(`${listPath}?state=ending&sort=name&page=2&q=%20청솔%20`)).status).toBe(200);
      expect((await request(server).get(`${listPath}?state=soon`)).status).toBe(400);
      expect((await request(server).get(`${listPath}?page=0`)).status).toBe(400);
    });
    expect(calls).toEqual(["page:all:ends:0:", "page:ending:name:50:청솔"]);
  });

  test("고객 한 명은 메일을 가리지 않고 싣고, 없는 고객은 404, 저장소 장애는 503이다", async () => {
    await withServer({ grants: granted, reader: countingReader([]) }, async (server) => {
      const found = await request(server).get(customerPath("4"));
      expect(found.status).toBe(200);
      expect(found.body).toMatchObject({ workspaceId: "4", name: { kind: "unnamed" }, members: [{ email: "grandpa@example.com" }] });
      expect((await request(server).get(customerPath("5"))).status).toBe(404);
      expect((await request(server).put(`${customerPath("5")}/name`).set("origin", origin).send({ name: "청솔" })).status).toBe(404);
    });
    await withServer({ grants: granted, reader: countingReader([], { failing: true }) }, async (server) => {
      expect((await request(server).get(listPath)).status).toBe(503);
    });
  });
});
