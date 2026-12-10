import { describe, expect, test } from "bun:test";
import { extensionV1Operations } from "@eatbid/contracts";
import request from "supertest";
import { createApp } from "../bootstrap/create-app";
import { parseEnvironment } from "../platform/config/environment";

const operation = extensionV1Operations.getExtensionCompatibility;

async function start(minimumVersion?: string) {
  const runtime = await createApp({
    environment: parseEnvironment({
      NODE_ENV: "test",
      PORT: "0",
      DATABASE_URL: "postgres://eatbid_api:test-only@127.0.0.1:1/eatbid_test",
      ...(minimumVersion === undefined ? {} : { EXTENSION_MINIMUM_VERSION: minimumVersion }),
    }),
    logWriter: () => undefined,
    databaseReadiness: { isReady: () => true },
  });
  const server = await runtime.listen(0, "127.0.0.1");
  return { runtime, server };
}

describe("확장 버전 판정 HTTP", () => {
  test("스위치가 꺼진 배포는 로그인 없이도 어떤 버전이든 supported로 답한다", async () => {
    const { runtime, server } = await start();
    try {
      const response = await request(server).get(operation.buildPath({ path: undefined, query: { version: "0.0.1" } }));
      expect(response.status).toBe(200);
      expect(response.body).toEqual({ verdict: "supported", minimumVersion: null });
    } finally {
      await runtime.shutdown();
    }
  });

  test("최소 버전을 켠 배포는 미만 버전에 update-required를 답하고 형식이 틀린 버전은 400이다", async () => {
    const { runtime, server } = await start("0.2.0");
    try {
      const old = await request(server).get(operation.buildPath({ path: undefined, query: { version: "0.1.0" } }));
      expect(old.body).toEqual({ verdict: "update-required", minimumVersion: "0.2.0" });
      const current = await request(server).get(operation.buildPath({ path: undefined, query: { version: "0.2.0" } }));
      expect(current.body).toEqual({ verdict: "supported", minimumVersion: "0.2.0" });
      const malformed = await request(server).get(`${operation.openApiPath}?version=v1`);
      expect(malformed.status).toBe(400);
    } finally {
      await runtime.shutdown();
    }
  });
});
