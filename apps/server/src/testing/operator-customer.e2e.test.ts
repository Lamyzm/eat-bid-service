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
import type { OperatorCustomerDetailRow, OperatorCustomerReader, OperatorCustomerRow } from "../modules/account/application/operator-customer-reader";
import type { OperatorGrantReader } from "../platform/auth/operator-grant-reader";
import { signedInSessionAuthenticator } from "../../fixtures/session-authenticator.fixture";

const environment = parseEnvironment({
  NODE_ENV: "test",
  PORT: "0",
  DATABASE_URL: "postgres://eatbid_api:test-only@127.0.0.1:1/eatbid_test",
});

/** 사업장 빼기는 고객 4의 사업장 40만 뺄 수 있다. 다른 고객의 사업장(50)은 forbidden이다. */
const revoked: string[] = [];
const accountRepository = {
  findPrincipalBySubject: async () => ({
    principalId: 11n,
    workspace: { workspaceId: 7n, name: "내 워크스페이스", role: "owner" as const },
  }),
  revokeBusiness: async (input: { readonly workspaceId: bigint; readonly registeredBusinessId: bigint }) => {
    revoked.push(`${input.workspaceId}:${input.registeredBusinessId}`);
    if (input.registeredBusinessId === 40n && input.workspaceId === 4n) {
      return { kind: "revoked", revokedAt: Temporal.Instant.from("2026-12-09T05:00:00Z") };
    }
    return input.registeredBusinessId === 50n ? { kind: "forbidden" } : { kind: "not-found" };
  },
} as unknown as AccountRepository;

/** 부르면 기록만 한다. 고객 4 하나만 있고 사업장·이용권이 없다. 목록은 `rows`를 준 시험에서만 줄이 있다. */
function countingReader(
  calls: string[],
  options: { readonly failing?: boolean; readonly rows?: readonly OperatorCustomerRow[]; readonly businesses?: OperatorCustomerDetailRow["businesses"] } = {},
): OperatorCustomerReader {
  const fail = () => {
    if (options.failing === true) throw new Error("db down");
  };
  return {
    findPage: async (filter) => {
      calls.push(`page:${filter.state}:${filter.sort}:${filter.offset}:${filter.query?.text ?? ""}`);
      fail();
      return { rows: options.rows ?? [], histories: new Map(), total: options.rows?.length ?? 0, counts: { all: 0, new: 0, active: 0, ending: 0, expired: 0, noValue: 0, over: 0, unobserved: 0, noArea: 0 } };
    },
    findNoteMatches: async (filter) => {
      calls.push(`notes:${filter.query?.text ?? ""}`);
      fail();
      return [];
    },
    findOne: async (workspaceId) => {
      calls.push("one");
      fail();
      return workspaceId === 4n
        ? {
          workspaceId,
          operatorName: null,
          createdAt: Temporal.Instant.from("2026-12-08T00:00:00Z"),
          members: [{ email: "user-b@example.com", joinedAt: Temporal.Instant.from("2026-12-08T00:00:00Z") }],
          businesses: options.businesses ?? [],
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
    expect(operations.revokeOperatorCustomerBusiness.buildPath({ path: { workspaceId: "4", businessId: "40" } }))
      .toBe("/api/v1/operator/customers/4/businesses/40");
  });

  test("운영자만 고객의 사업장을 빼고 뺀 뒤의 고객을 받으며, 그 고객의 사업장이 아니면 404다", async () => {
    revoked.length = 0;
    const businessPath = (workspaceId: string, businessId: string) =>
      operations.revokeOperatorCustomerBusiness.buildPath({ path: { workspaceId, businessId } });
    await withServer({ grants: { hasActiveGrant: async () => false }, reader: countingReader([]) }, async (server) => {
      expect((await request(server).delete(businessPath("4", "40")).set("origin", origin)).status).toBe(403);
    });
    expect(revoked).toEqual([]);
    await withServer({ grants: granted, reader: countingReader([]) }, async (server) => {
      const done = await request(server).delete(businessPath("4", "40")).set("origin", origin);
      expect(done.status).toBe(200);
      expect(done.body).toMatchObject({ workspaceId: "4", businesses: [] });
      expect((await request(server).delete(businessPath("4", "50")).set("origin", origin)).status).toBe(404);
      expect((await request(server).delete("/api/v1/operator/customers/4/businesses/0").set("origin", origin)).status).toBe(400);
    });
    expect(revoked).toEqual(["4:40", "4:50"]);
  });

  test("운영자 권한이 없으면 목록·한 명·이름 바꾸기 모두 403이고 저장소를 부르지 않는다", async () => {
    const calls: string[] = [];
    await withServer({ grants: { hasActiveGrant: async () => false }, reader: countingReader(calls) }, async (server) => {
      expect((await request(server).get(listPath)).status).toBe(403);
      expect((await request(server).get(customerPath("4"))).status).toBe(403);
      expect((await request(server).put(`${customerPath("4")}/name`).set("origin", origin).send({ name: "해들" })).status).toBe(403);
    });
    expect(calls).toEqual([]);
  });

  test("운영자는 기본 조건으로 첫 쪽을 받고, 계약 밖 조건은 400이다", async () => {
    const calls: string[] = [];
    await withServer({ grants: granted, reader: countingReader(calls) }, async (server) => {
      const first = await request(server).get(listPath);
      expect(first.status).toBe(200);
      expect(first.body).toMatchObject({ items: [], total: 0, page: 1, pageSize: 50 });
      expect((await request(server).get(`${listPath}?state=ending&sort=name&page=2&q=%20해들%20`)).status).toBe(200);
      expect((await request(server).get(`${listPath}?state=soon`)).status).toBe(400);
      expect((await request(server).get(`${listPath}?page=0`)).status).toBe(400);
    });
    expect(calls).toEqual(["page:all:ends:0:", "page:ending:name:50:해들"]);
  });

  test("칸 수와 사업장 목록, 맡은 지역은 물은 요청의 줄과 칩 수에만 있고, 묻지 않은 응답의 key는 지금 화면이 아는 그대로다", async () => {
    const row: OperatorCustomerRow = {
      workspaceId: 4n, operatorName: null, representativeLabel: null, createdAt: Temporal.Instant.from("2026-12-08T00:00:00Z"), loginEmails: [],
      seatAreas: [{ codeValueId: 9103n, code: "15653", scheme: "eat:eligibility-area", label: "경남/김해시" }],
      businessCount: 6, businessSlots: 5, sameNumberBusinessCount: 0, blockedBusinessCount: 0, isNew: false, monthBidCount: 0,
      businesses: [{
        registeredBusinessId: 31n, businessNumber: "9000000016", registeredAt: Temporal.Instant.from("2026-12-08T00:10:00Z"),
        supplier: { kind: "linked", supplierPartyId: 77n, label: "가나푸드" }, learned: true,
        sameNumberCustomers: [{ workspaceId: 9n, operatorName: "홍길동" }],
      }],
    };
    await withServer({ grants: granted, reader: countingReader([], { rows: [row, { ...row, workspaceId: 5n, businessSlots: null }] }) }, async (server) => {
      const plain = await request(server).get(listPath);
      expect(plain.status).toBe(200);
      expect(plain.body.items.map((item: object) => "businessSlots" in item || "businesses" in item)).toEqual([false, false]);
      expect("over" in plain.body.counts || "unobserved" in plain.body.counts).toBe(false);
      const asked = await request(server).get(`${listPath}?include=business-slots&state=over`);
      expect(asked.status).toBe(200);
      expect(asked.body.items.map((item: { businessSlots: number | null }) => item.businessSlots)).toEqual([5, null]);
      expect(asked.body.items[0].businesses).toEqual([{
        registeredBusinessId: "31", businessNumber: "9000000016", registeredAt: "2026-12-08T00:10:00Z", label: "가나푸드",
        sameNumberCustomers: [{ workspaceId: "9", operatorName: "홍길동" }], status: "no-pass",
      }]);
      expect(asked.body.counts).toMatchObject({ over: 0, unobserved: 0 });
      // 칸 수만 아는 배포 사이의 화면이다. 맡은 지역 key가 섞이면 그 화면이 응답을 거절한다.
      expect("seatAreas" in asked.body.items[0] || "noArea" in asked.body.counts).toBe(false);
      const withAreas = await request(server).get(`${listPath}?include=seat-areas&state=no-area`);
      expect(withAreas.body.items[0]).toMatchObject({
        businessSlots: 5, seatAreas: [{ codeValueId: "9103", code: "15653", scheme: "eat:eligibility-area", label: "경남/김해시" }],
      });
      expect(withAreas.body.counts).toMatchObject({ over: 0, unobserved: 0, noArea: 0 });
      expect((await request(server).get(`${listPath}?include=phone`)).status).toBe(400);
    });
  });

  test("같은 번호를 등록한 고객의 이름은 물은 고객 한 명 응답에만 있고, 묻지 않은 응답은 고객 번호만 싣는다", async () => {
    const businesses: OperatorCustomerDetailRow["businesses"] = [{
      registeredBusinessId: 31n, businessNumber: "9000000016", registeredAt: Temporal.Instant.from("2026-12-08T00:10:00Z"),
      supplier: { kind: "unobserved" }, learned: false, monthBidCount: 0,
      sameNumberCustomers: [{ workspaceId: 9n, operatorName: null }, { workspaceId: 12n, operatorName: "홍길동" }],
    }];
    await withServer({ grants: granted, reader: countingReader([], { businesses }) }, async (server) => {
      const plain = await request(server).get(customerPath("4"));
      expect([plain.status, plain.body.businesses[0].sameNumberWorkspaceIds, "sameNumberCustomers" in plain.body.businesses[0]]).toEqual([200, ["9", "12"], false]);
      const asked = await request(server).get(`${customerPath("4")}?include=same-number-customers`);
      expect(asked.body.businesses[0].sameNumberCustomers).toEqual([
        { workspaceId: "9", operatorName: null },
        { workspaceId: "12", operatorName: "홍길동" },
      ]);
      expect((await request(server).get(`${customerPath("4")}?include=phone`)).status).toBe(400);
    });
  });

  test("기록 조각 조회는 고객 한 명 경로와 겹치지 않고, 검색어를 걷어 묻고 빈 검색어는 400, 운영자가 아니면 403이다", async () => {
    const calls: string[] = [];
    const matchPath = "/api/v1/operator/customer-note-matches";
    await withServer({ grants: { hasActiveGrant: async () => false }, reader: countingReader(calls) }, async (server) => {
      expect((await request(server).get(`${matchPath}?q=김철수`)).status).toBe(403);
    });
    await withServer({ grants: granted, reader: countingReader(calls) }, async (server) => {
      const found = await request(server).get(`${matchPath}?q=%20${encodeURIComponent("김철수")}%20`);
      expect(found.status).toBe(200);
      expect(found.body).toEqual({ items: [] });
      expect((await request(server).get(`${matchPath}?q=`)).status).toBe(400);
      expect((await request(server).get(matchPath)).status).toBe(400);
    });
    expect(calls).toEqual(["notes:김철수"]);
  });

  test("고객 한 명은 메일을 가리지 않고 싣고, 없는 고객은 404, 저장소 장애는 503이다", async () => {
    await withServer({ grants: granted, reader: countingReader([]) }, async (server) => {
      const found = await request(server).get(customerPath("4"));
      expect(found.status).toBe(200);
      expect(found.body).toMatchObject({ workspaceId: "4", name: { kind: "unnamed" }, members: [{ email: "user-b@example.com" }] });
      expect((await request(server).get(customerPath("5"))).status).toBe(404);
      expect((await request(server).put(`${customerPath("5")}/name`).set("origin", origin).send({ name: "해들" })).status).toBe(404);
    });
    await withServer({ grants: granted, reader: countingReader([], { failing: true }) }, async (server) => {
      expect((await request(server).get(listPath)).status).toBe(503);
    });
  });
});
