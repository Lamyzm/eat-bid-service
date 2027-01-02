// docker 없이 Nest ingress만 세우고 업체 전화번호의 guard, 입력 검증, 장애 응답을 실제 HTTP로 확인한다. DB는 닿지 않는 주소다.
import { describe, expect, test } from "bun:test";
import type { Server } from "node:http";
import request from "supertest";
import { operatorFirmPhoneFetchedSources, operatorFirmPhoneV1Operations } from "@eatbid/contracts";

import { signedInSessionAuthenticator } from "../../../../../fixtures/session-authenticator.fixture";
import { createApp } from "../../../../bootstrap/create-app";
import { parseEnvironment } from "../../../../platform/config/environment";
import type { AccountRepository } from "../../application/account-repository";

const accountRepository = {
  findPrincipalBySubject: async () => ({ principalId: 11n, workspace: { workspaceId: 7n, name: "내 워크스페이스", role: "owner" as const } }),
} as unknown as AccountRepository;

async function withServer(granted: boolean, run: (server: Server) => Promise<void>): Promise<void> {
  const runtime = await createApp({
    environment: parseEnvironment({ NODE_ENV: "test", PORT: "0", DATABASE_URL: "postgres://eatbid_api:test-only@127.0.0.1:1/eatbid_test" }),
    logWriter: () => undefined,
    databaseReadiness: { isReady: () => true },
    accountRepository,
    operatorGrantReader: { hasActiveGrant: async () => granted },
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
const firm = { supplierPartyId: "42" };
const phones = operatorFirmPhoneV1Operations.getOperatorFirmPhones.buildPath({ path: firm });
const seen = { seen: "none" } as const;
/** 본 칸(`seen`)은 빠뜨린 요청도 보내야 해서 주소에서 떼고 요청마다 붙인다. */
const withoutQuery = (path: string) => path.split("?")[0]!;
const biznoPhone = withoutQuery(operatorFirmPhoneV1Operations.removeOperatorFirmPhone.buildPath({ path: { ...firm, source: "bizno" }, query: seen }));
const chosenPhone = withoutQuery(operatorFirmPhoneV1Operations.chooseOperatorFirmPhone.buildPath({ path: firm, query: seen }));
const body = { phoneNumber: "055-900-0000", source: { kind: "bizno" } };

describe("업체 전화번호 HTTP 경계", () => {
  test("운영자 권한이 없으면 읽기와 쓰기가 모두 403이다", async () => {
    await withServer(false, async (server) => {
      const statuses = await Promise.all([
        request(server).get(phones),
        request(server).put(phones).query(seen).set("Origin", origin).send(body),
        request(server).delete(biznoPhone).query(seen).set("Origin", origin),
        request(server).put(chosenPhone).query(seen).set("Origin", origin).send({ source: "bizno" }),
      ].map(async (sent) => (await sent).status));
      expect(statuses).toEqual([403, 403, 403, 403]);
    });
  });

  test("뒷자리를 가린 번호, 사람이 적는 조달청 번호, 본 칸을 밝히지 않은 쓰기는 400이고, DB에 닿지 못하면 503이다", async () => {
    await withServer(true, async (server) => {
      const save = (sent: object, query: object = seen) => request(server).put(phones).query(query).set("Origin", origin).send(sent);
      expect((await save({ ...body, phoneNumber: "055-900-****" })).status).toBe(400);
      for (const kind of operatorFirmPhoneFetchedSources) expect((await save({ ...body, source: { kind } })).status).toBe(400);
      expect((await save({ ...body, savedByPrincipalId: "1" })).status).toBe(400);
      expect((await save(body, {})).status).toBe(400);
      expect((await request(server).delete(biznoPhone).set("Origin", origin)).status).toBe(400);
      expect((await request(server).delete(biznoPhone.replace("bizno", "unknown")).query(seen).set("Origin", origin)).status).toBe(400);
      expect((await request(server).put(chosenPhone).query(seen).set("Origin", origin).send({ source: "unknown" })).status).toBe(400);

      expect((await save(body)).status).toBe(503);
      expect((await request(server).get(phones)).status).toBe(503);
      expect((await request(server).delete(biznoPhone).query(seen).set("Origin", origin)).status).toBe(503);
      expect((await request(server).put(chosenPhone).query(seen).set("Origin", origin).send({ source: "bizno" })).status).toBe(503);
    });
  });
});
