// docker 없이 Nest ingress만 세우고 계약 경로·guard·응답 schema를 실제 HTTP로 확인한다. 저장소는 주입한 port이며 SQL 경계는
// `result-seen-cursor.integration.test.ts`가 실제 PostgreSQL로 따로 고정한다.
import { describe, expect, test } from "bun:test";
import type { Server } from "node:http";
import request from "supertest";
import { myResultSeenCursorV1Operations } from "@eatbid/contracts";
import { fixedClock, Temporal } from "@eatbid/domain";

import { createApp } from "../bootstrap/create-app";
import { parseEnvironment } from "../platform/config/environment";
import type { AccountRepository } from "../modules/account/application/account-repository";
import type {
  AdvanceResultSeenCursorInput,
  ResultSeenCursorReader,
  ResultSeenCursorStore,
} from "../modules/account/application/result-seen-cursor-repository";
import { signedInSessionAuthenticator } from "../../fixtures/session-authenticator.fixture";

const NOW = Temporal.Instant.from("2026-12-20T03:30:00Z");
const origin = "http://localhost:3000";
const markPath = myResultSeenCursorV1Operations.markMyResultsSeen.buildPath({ path: undefined });

const environment = parseEnvironment({
  NODE_ENV: "test",
  PORT: "0",
  DATABASE_URL: "postgres://eatbid_api:test-only@127.0.0.1:1/eatbid_test",
});

/** owner가 아닌 구성원이다. 확인은 자기 기록이라 owner 판정 없이 지나가야 한다. */
const accountRepository = {
  findPrincipalBySubject: async () => ({
    principalId: 11n,
    workspace: { workspaceId: 7n, name: "내 워크스페이스", role: "member" as const },
  }),
} as unknown as AccountRepository;

/** 저장된 커서보다 이른 요청은 바꾸지 않는 저장소 흉내다. 실제 SQL의 뒤로 가지 않음은 통합 시험이 고정한다. */
function memoryStore(): { readonly store: ResultSeenCursorReader & ResultSeenCursorStore; readonly calls: AdvanceResultSeenCursorInput[] } {
  const calls: AdvanceResultSeenCursorInput[] = [];
  let stored: { seenThrough: Temporal.Instant; updatedAt: Temporal.Instant } | null = null;
  return {
    calls,
    store: {
      readCursor: async () => stored,
      advanceCursor: async (input) => {
        calls.push(input);
        if (stored === null || Temporal.Instant.compare(stored.seenThrough, input.seenThrough) < 0) {
          stored = { seenThrough: input.seenThrough, updatedAt: input.now };
        }
        return stored;
      },
    },
  };
}

async function withServer(
  store: ResultSeenCursorReader & ResultSeenCursorStore,
  run: (server: Server) => Promise<void>,
): Promise<void> {
  const application = await createApp({
    environment,
    logWriter: () => undefined,
    databaseReadiness: { isReady: () => true },
    clock: fixedClock(NOW),
    sessionAuthenticator: signedInSessionAuthenticator,
    accountRepository,
    resultSeenCursorStore: store,
  } as never);
  const server = await application.listen(0, "127.0.0.1");
  try {
    await run(server);
  } finally {
    await application.shutdown();
  }
}

describe("결과 확인 커서 HTTP 경계", () => {
  test("세션의 principal과 그 workspace 커서를 옮기고 저장된 커서를 돌려준다", async () => {
    const { store, calls } = memoryStore();
    await withServer(store, async (server) => {
      const response = await request(server).post(markPath).set("origin", origin)
        .send({ seenThrough: "2026-12-20T03:21:00Z" });

      expect(response.status).toBe(200);
      expect(response.body).toEqual({ seenThrough: "2026-12-20T03:21:00Z" });
      expect(response.headers["cache-control"]).toBe("private, no-store");
      expect(calls.map((call) => call.key)).toEqual([{ workspaceId: 7n, principalId: 11n }]);
      expect(calls[0]!.now.equals(NOW)).toBe(true);
    });
  });

  test("더 이른 시각을 보내면 커서는 그대로이고 서버 시각보다 늦은 시각은 서버 시각으로 잘린다", async () => {
    const { store } = memoryStore();
    await withServer(store, async (server) => {
      await request(server).post(markPath).set("origin", origin).send({ seenThrough: "2026-12-20T03:21:00Z" });

      const earlier = await request(server).post(markPath).set("origin", origin)
        .send({ seenThrough: "2026-12-20T02:00:00Z" });
      expect(earlier.status).toBe(200);
      expect(earlier.body).toEqual({ seenThrough: "2026-12-20T03:21:00Z" });

      const future = await request(server).post(markPath).set("origin", origin)
        .send({ seenThrough: "2026-12-21T00:00:00Z" });
      expect(future.status).toBe(200);
      expect(future.body).toEqual({ seenThrough: "2026-12-20T03:30:00Z" });
    });
  });

  test("다른 사람·다른 workspace를 고르는 본문과 잘못된 시각은 저장소에 닿기 전에 400이다", async () => {
    const { store, calls } = memoryStore();
    await withServer(store, async (server) => {
      for (const body of [
        { seenThrough: "2026-12-20T03:21:00Z", principalId: "12" },
        { seenThrough: "2026-12-20T03:21:00Z", workspaceId: "8" },
        { seenThrough: "2026-12-20T12:21:00+09:00" },
        { seenThrough: "2026-12-20T03:21:00.10Z" },
        {},
      ]) {
        const response = await request(server).post(markPath).set("origin", origin).send(body);
        expect(response.status).toBe(400);
      }
      expect(calls).toEqual([]);
    });
  });

  test("Origin 없는 상태 변경은 거부하고 저장소에 닿지 않는다", async () => {
    const { store, calls } = memoryStore();
    await withServer(store, async (server) => {
      const response = await request(server).post(markPath).send({ seenThrough: "2026-12-20T03:21:00Z" });
      expect(response.status).toBe(403);
      expect(calls).toEqual([]);
    });
  });

  test("저장소를 쓸 수 없으면 503으로 닫는다", async () => {
    const broken: ResultSeenCursorReader & ResultSeenCursorStore = {
      readCursor: async () => null,
      advanceCursor: async () => { throw new Error("connection reset"); },
    };
    await withServer(broken, async (server) => {
      const response = await request(server).post(markPath).set("origin", origin)
        .send({ seenThrough: "2026-12-20T03:21:00Z" });
      expect(response.status).toBe(503);
      expect(response.body.code).toBe("DEPENDENCY_UNAVAILABLE");
    });
  });
});
