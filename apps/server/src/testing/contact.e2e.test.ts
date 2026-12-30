// docker 없이 Nest ingress만 세워 운영자 연락처 설정과 고객 연락처·전화번호 경로의 guard·계약 경로·입력 검증·응답 schema를 실제
// HTTP로 확인한다. 저장소는 주입한 메모리 port이며 SQL은 contact.integration 시험이 실제 PostgreSQL로 고정한다.
import { describe, expect, test } from "bun:test";
import type { Server } from "node:http";
import request from "supertest";
import { myContactV1Operations, operatorContactSettingV1Operations, operatorCustomerV1Operations } from "@eatbid/contracts";
import { Temporal } from "@eatbid/domain";

import { createApp } from "../bootstrap/create-app";
import { parseEnvironment } from "../platform/config/environment";
import type { AccountRepository } from "../modules/account/application/account-repository";
import type { ContactRepository, OperatorContactSettingRecord } from "../modules/account/application/contact-repository";
import type { OperatorGrantReader } from "../platform/auth/operator-grant-reader";
import { signedInSessionAuthenticator } from "../../fixtures/session-authenticator.fixture";

const environment = parseEnvironment({
  NODE_ENV: "test",
  PORT: "0",
  DATABASE_URL: "postgres://eatbid_api:test-only@127.0.0.1:1/eatbid_test",
});

const origin = "http://localhost:3000";
const UPDATED_AT = Temporal.Instant.from("2026-12-09T01:00:00Z");

function accountRepository(role: "owner" | "member"): AccountRepository {
  return {
    findPrincipalBySubject: async () => ({
      principalId: 11n,
      workspace: { workspaceId: 7n, name: "내 워크스페이스", role },
    }),
  } as unknown as AccountRepository;
}

/** 메모리에 한 줄을 두고, 부른 일을 기록한다. 권한 없는 요청과 잘못된 입력이 저장소에 닿지 않는지 본다. */
function memoryRepository(calls: string[]): ContactRepository {
  let setting: OperatorContactSettingRecord = {
    contact: { phoneNumber: null, bankAccount: null },
    updatedAt: null,
    updatedByPrincipalId: null,
  };
  const phones = new Map<bigint, string>();
  return {
    readOperatorContact: async () => { calls.push("readOperatorContact"); return setting; },
    replaceOperatorContact: async (input) => {
      calls.push(`replaceOperatorContact:${input.actorPrincipalId}`);
      setting = { contact: input.contact, updatedAt: UPDATED_AT, updatedByPrincipalId: input.actorPrincipalId };
      return setting;
    },
    readWorkspaceContactPhone: async (workspaceId) => {
      calls.push(`readWorkspaceContactPhone:${workspaceId}`);
      return phones.get(workspaceId) ?? null;
    },
    // 메모리 저장소에는 고객 7 하나만 있다. 다른 번호는 없는 고객이다.
    readCustomerContact: async (workspaceId) => {
      calls.push(`readCustomerContact:${workspaceId}`);
      if (workspaceId !== 7n) return null;
      const phoneNumber = phones.get(workspaceId) ?? null;
      return { phoneNumber, contactName: phoneNumber === null ? null : "홍길동" };
    },
    replaceWorkspaceContactPhone: async (input) => {
      calls.push(`replaceWorkspaceContactPhone:${input.workspaceId}:${input.actorPrincipalId}`);
      if (input.phoneNumber === null) phones.delete(input.workspaceId);
      else phones.set(input.workspaceId, input.phoneNumber);
      return input.phoneNumber;
    },
  };
}

async function withServer(
  options: {
    readonly grants: OperatorGrantReader;
    readonly contactRepository: ContactRepository;
    readonly role?: "owner" | "member";
  },
  run: (server: Server) => Promise<void>,
): Promise<void> {
  const runtime = await createApp({
    environment,
    logWriter: () => undefined,
    databaseReadiness: { isReady: () => true },
    accountRepository: accountRepository(options.role ?? "owner"),
    operatorGrantReader: options.grants,
    contactRepository: options.contactRepository,
    sessionAuthenticator: signedInSessionAuthenticator,
  });
  const server = await runtime.listen(0, "127.0.0.1");
  try {
    await run(server);
  } finally {
    await runtime.shutdown();
  }
}

const settingPath = operatorContactSettingV1Operations.getOperatorContactSetting.buildPath({ path: undefined });
const operatorContactPath = myContactV1Operations.getMyOperatorContact.buildPath({ path: undefined });
const phonePath = myContactV1Operations.getMyContactPhone.buildPath({ path: undefined });
const granted: OperatorGrantReader = { hasActiveGrant: async () => true };
const denied: OperatorGrantReader = { hasActiveGrant: async () => false };
const bankAccount = { bankName: "농협", accountNumber: "301-0000-0000-00", accountHolder: "eatbid" };

describe("운영자 연락처 설정 HTTP 경계", () => {
  test("넣기 전에는 두 칸이 비어 있고 바꾼 사람·시각도 없다", async () => {
    await withServer({ grants: granted, contactRepository: memoryRepository([]) }, async (server) => {
      const response = await request(server).get(settingPath);
      expect(response.status).toBe(200);
      expect(response.body).toEqual({
        contact: { phoneNumber: null, bankAccount: null },
        updatedAt: null,
        updatedByPrincipalId: null,
      });
    });
  });

  test("운영자가 넣은 번호와 계좌를 고객이 같은 꼴로 읽고, 바꾼 운영자 번호는 고객에게 가지 않는다", async () => {
    const calls: string[] = [];
    await withServer({ grants: granted, contactRepository: memoryRepository(calls) }, async (server) => {
      const saved = await request(server).put(settingPath).set("origin", origin)
        .send({ phoneNumber: "010-1234-5678", bankAccount });
      expect(saved.status).toBe(200);
      expect(saved.body).toEqual({
        contact: { phoneNumber: "010-1234-5678", bankAccount },
        updatedAt: "2026-12-09T01:00:00Z",
        updatedByPrincipalId: "11",
      });

      const customer = await request(server).get(operatorContactPath);
      expect(customer.status).toBe(200);
      expect(customer.body).toEqual({ contact: { phoneNumber: "010-1234-5678", bankAccount } });
    });
    // 행위자는 세션에서 온 principal이다.
    expect(calls).toContain("replaceOperatorContact:11");
  });

  test("운영자 권한이 없으면 조회·저장이 403이고 저장소를 부르지 않는다", async () => {
    const calls: string[] = [];
    await withServer({ grants: denied, contactRepository: memoryRepository(calls) }, async (server) => {
      expect((await request(server).get(settingPath)).status).toBe(403);
      expect((await request(server).put(settingPath).set("origin", origin).send({ phoneNumber: null, bankAccount: null })).status)
        .toBe(403);
    });
    expect(calls).toEqual([]);
  });

  test("계약 밖 입력은 400이고 저장소를 부르지 않는다", async () => {
    const calls: string[] = [];
    await withServer({ grants: granted, contactRepository: memoryRepository(calls) }, async (server) => {
      for (const body of [
        { phoneNumber: "01012345678", bankAccount: null },
        { phoneNumber: null, bankAccount: { bankName: "농협" } },
        { phoneNumber: null, bankAccount: null, amount: "100000" },
        { phoneNumber: null, bankAccount: null, updatedByPrincipalId: "1" },
      ]) {
        expect((await request(server).put(settingPath).set("origin", origin).send(body)).status).toBe(400);
      }
    });
    expect(calls).toEqual([]);
  });
});

describe("내 계정 전화번호 HTTP 경계", () => {
  test("넣지 않으면 null이고, 넣은 뒤 읽히며, null로 지운다", async () => {
    const calls: string[] = [];
    await withServer({ grants: denied, contactRepository: memoryRepository(calls) }, async (server) => {
      expect((await request(server).get(phonePath)).body).toEqual({ phoneNumber: null });
      const saved = await request(server).put(phonePath).set("origin", origin).send({ phoneNumber: "010-9876-5432" });
      expect(saved.status).toBe(200);
      expect(saved.body).toEqual({ phoneNumber: "010-9876-5432" });
      expect((await request(server).get(phonePath)).body).toEqual({ phoneNumber: "010-9876-5432" });
      expect((await request(server).put(phonePath).set("origin", origin).send({ phoneNumber: null })).body)
        .toEqual({ phoneNumber: null });
    });
    expect(calls).toContain("replaceWorkspaceContactPhone:7:11");
  });

  test("owner가 아니면 바꾸지 못하고 저장소를 부르지 않는다", async () => {
    const calls: string[] = [];
    await withServer({ grants: denied, contactRepository: memoryRepository(calls), role: "member" }, async (server) => {
      expect((await request(server).put(phonePath).set("origin", origin).send({ phoneNumber: "010-9876-5432" })).status)
        .toBe(403);
    });
    expect(calls).toEqual([]);
  });

  test("전화번호 꼴이 아니면 400이다", async () => {
    await withServer({ grants: denied, contactRepository: memoryRepository([]) }, async (server) => {
      expect((await request(server).put(phonePath).set("origin", origin).send({ phoneNumber: "전화 주세요" })).status).toBe(400);
      expect((await request(server).put(phonePath).set("origin", origin).send({})).status).toBe(400);
    });
  });
});

describe("운영자가 읽는 고객 연락받을 번호 HTTP 경계(#682)", () => {
  const customerPhonePath = (workspaceId: string) =>
    operatorCustomerV1Operations.getOperatorCustomerContactPhone.buildPath({ path: { workspaceId } });

  test("고객이 남긴 번호를 운영자가 읽고, 남기지 않았으면 null이다", async () => {
    await withServer({ grants: granted, contactRepository: memoryRepository([]) }, async (server) => {
      const before = await request(server).get(customerPhonePath("7"));
      expect([before.status, before.body]).toEqual([200, { phoneNumber: null }]);

      const saved = await request(server).put(phonePath).set("origin", origin).send({ phoneNumber: "010-2222-3333" });
      expect(saved.status).toBe(200);

      const after = await request(server).get(customerPhonePath("7"));
      expect([after.status, after.body]).toEqual([200, { phoneNumber: "010-2222-3333" }]);
    });
  });

  test("이름은 요청했을 때만 싣는다. 옛 화면은 모르는 칸이 있는 응답을 통째로 버린다", async () => {
    await withServer({ grants: granted, contactRepository: memoryRepository([]) }, async (server) => {
      const withName = operatorCustomerV1Operations.getOperatorCustomerContactPhone
        .buildPath({ path: { workspaceId: "7" }, query: { include: "contact-name" } });
      expect((await request(server).get(withName)).body).toEqual({ phoneNumber: null, contactName: null });
      await request(server).put(phonePath).set("origin", origin).send({ phoneNumber: "010-2222-3333" });

      expect((await request(server).get(withName)).body).toEqual({ phoneNumber: "010-2222-3333", contactName: "홍길동" });
      expect((await request(server).get(customerPhonePath("7"))).body).toEqual({ phoneNumber: "010-2222-3333" });
      expect((await request(server).get(`${customerPhonePath("7")}?include=email`)).status).toBe(400);
    });
  });

  test("운영자 권한이 없는 고객 계정은 남의 번호를 못 읽고 저장소에 닿지 않는다", async () => {
    const calls: string[] = [];
    await withServer({ grants: denied, contactRepository: memoryRepository(calls) }, async (server) => {
      expect((await request(server).get(customerPhonePath("7"))).status).toBe(403);
    });
    expect(calls).toEqual([]);
  });

  test("없는 고객은 번호 없음이 아니라 404이고, 형식이 틀린 번호는 400이다", async () => {
    await withServer({ grants: granted, contactRepository: memoryRepository([]) }, async (server) => {
      expect((await request(server).get(customerPhonePath("8"))).status).toBe(404);
      // 경로 builder는 틀린 번호를 만들지 않으므로 맞는 경로의 번호 자리만 바꿔 보낸다.
      expect((await request(server).get(customerPhonePath("7").replace("/7/", "/07/"))).status).toBe(400);
    });
  });
});
