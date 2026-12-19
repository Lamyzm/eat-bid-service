// docker PostgreSQL이 필요한 통합 시험이다. 가입 동의가 계정과 같은 transaction에 남는지, 수신 동의 기록이 쌓이기만 하는지,
// 첫 화면 시각이 처음 한 번만 남는지를 실제 migration DB·실제 Nest·실제 서명 세션 위에서 고정한다(#1090).
import { describe, expect, test } from "bun:test";
import request from "supertest";
import { drizzle } from "drizzle-orm/postgres-js";
import { currentTermsEffectiveDate, meV1Operations, mySignupConsentV1Operations } from "@eatbid/contracts";

import { createApp } from "../bootstrap/create-app";
import { DrizzleAccountRepository } from "../modules/account/infrastructure/drizzle/drizzle-account-repository";
import { parseEnvironment } from "../platform/config/environment";
import { withAccountDatabase } from "../../fixtures/account.fixture";
import { createTestAuth, signInThroughAdapter, sqlLiteral, testAuthSecret } from "../../fixtures/auth-session.fixture";

const origin = "http://localhost:3000";
const initializePath = meV1Operations.initializeCurrentAccount.buildPath({ path: undefined });
const marketingPath = mySignupConsentV1Operations.getMyMarketingConsent.buildPath({ path: undefined });
const welcomePath = mySignupConsentV1Operations.getMyWelcome.buildPath({ path: undefined });

async function withServer<A>(
  databaseUrl: string,
  work: (server: Awaited<ReturnType<Awaited<ReturnType<typeof createApp>>["listen"]>>) => Promise<A>,
): Promise<A> {
  const runtime = await createApp({
    environment: parseEnvironment({
      NODE_ENV: "test",
      PORT: "0",
      CORS_ORIGINS: origin,
      DATABASE_URL: databaseUrl,
      BETTER_AUTH_SECRET: testAuthSecret,
      BETTER_AUTH_URL: origin,
      GOOGLE_CLIENT_ID: "test-client-id",
      GOOGLE_CLIENT_SECRET: "test-client-secret",
    }),
    logWriter: () => undefined,
    databaseReadiness: { isReady: () => Promise.resolve(true) },
  });
  const server = await runtime.listen(0, "127.0.0.1");
  try {
    return await work(server);
  } finally {
    await runtime.shutdown();
  }
}

type Owner = { unsafe: (query: string) => Promise<Array<Record<string, unknown>>> };

async function countsFor(owner: Owner, subject: string): Promise<Record<string, unknown>> {
  const [row] = await owner.unsafe(`
    select
      (select count(*)::int from app.identity_subject where subject = '${sqlLiteral(subject)}') as identities,
      (select count(*)::int from app.terms_consent consent
         join app.identity_subject identity on identity.principal_id = consent.principal_id
        where identity.subject = '${sqlLiteral(subject)}') as terms,
      (select count(*)::int from app.marketing_consent_event event
         join app.identity_subject identity on identity.principal_id = event.principal_id
        where identity.subject = '${sqlLiteral(subject)}') as marketing
  `);
  return row ?? {};
}

describe("가입 동의·첫 화면 HTTP 경계", () => {
  test("동의를 보낸 새 계정은 계정·약관 동의·수신 동의 줄이 함께 생기고 다시 불러도 줄이 늘지 않는다", async () => {
    await withAccountDatabase(async ({ api, apiUrl, owner }) => {
      const { auth } = createTestAuth(api);
      const session = await signInThroughAdapter(auth, { email: "consent-new@example.com" });
      const cookie = session.headers.get("cookie")!;
      const body = { termsConsent: { effectiveDate: currentTermsEffectiveDate }, marketingConsent: true };

      await withServer(apiUrl, async (server) => {
        const created = await request(server).post(initializePath).set("cookie", cookie).set("origin", origin).send(body);
        expect(created.status).toBe(200);
        expect(await countsFor(owner, session.userId)).toEqual({ identities: 1, terms: 1, marketing: 1 });
        const [terms] = await owner.unsafe(`
          select to_char(terms_effective_date, 'YYYY-MM-DD') as effective_date from app.terms_consent
           where principal_id = ${sqlLiteral(created.body.principalId)}
        `);
        expect(terms?.effective_date).toBe(currentTermsEffectiveDate);

        // 복구 경로로 다시 부른 요청은 본문을 읽지 않는다. 동의 줄이 둘이 되면 같은 판에 두 번 동의한 기록이 된다.
        const again = await request(server).post(initializePath).set("cookie", cookie).set("origin", origin).send(body);
        expect(again.status).toBe(200);
        expect(again.body.principalId).toBe(created.body.principalId);
        expect(await countsFor(owner, session.userId)).toEqual({ identities: 1, terms: 1, marketing: 1 });

        const marketing = await request(server).get(marketingPath).set("cookie", cookie);
        expect(marketing.status).toBe(200);
        expect(marketing.body.granted).toBe(true);
        expect(marketing.body.changedAt).not.toBeNull();
      });
    });
  }, 300_000);

  test("옛 판 약관 동의는 409이고 계정도 동의 줄도 생기지 않는다", async () => {
    await withAccountDatabase(async ({ api, apiUrl, owner }) => {
      const { auth } = createTestAuth(api);
      const session = await signInThroughAdapter(auth, { email: "consent-stale@example.com" });
      const cookie = session.headers.get("cookie")!;

      await withServer(apiUrl, async (server) => {
        const stale = await request(server).post(initializePath).set("cookie", cookie).set("origin", origin)
          .send({ termsConsent: { effectiveDate: "2026-01-01" }, marketingConsent: true });
        expect(stale.status).toBe(409);
        expect(stale.body.code).toBe("CONFLICT");

        const malformed = await request(server).post(initializePath).set("cookie", cookie).set("origin", origin)
          .send({ termsConsent: { effectiveDate: "2026/12/10" } });
        expect(malformed.status).toBe(400);
        expect(await countsFor(owner, session.userId)).toEqual({ identities: 0, terms: 0, marketing: 0 });
      });
    });
  }, 300_000);

  test("동의 줄을 쓰다 실패하면 계정도 함께 되돌아간다", async () => {
    await withAccountDatabase(async ({ api, owner }) => {
      const repository = new DrizzleAccountRepository(drizzle({ client: api }));
      // 꼴은 맞지만 없는 날짜라 DB가 동의 줄을 거절한다. 그 거절이 이미 넣은 principal·identity까지 되돌려야 한다.
      // `expect(...).rejects`로 받으면 Bun에서 BEGIN 뒤 첫 질의가 나가지 않고 멈춘다. 결과를 직접 받아 단언한다.
      const failure = await repository.initializeAccount({
        subject: "atomic-consent",
        workspaceName: "시험",
        consent: { termsEffectiveDate: "2026-02-30", marketingConsent: true },
      }).then(() => null, (error: unknown) => error);
      expect(failure).toBeInstanceOf(Error);
      expect(await countsFor(owner, "atomic-consent")).toEqual({ identities: 0, terms: 0, marketing: 0 });
      const [workspaces] = await owner.unsafe(`select count(*)::int as total from app.workspace where name = '시험'`);
      expect(workspaces?.total).toBe(0);
    });
  }, 300_000);

  test("이미 만든 계정과 본문 없는 옛 화면 요청은 동의 줄 없이 그대로 쓴다", async () => {
    await withAccountDatabase(async ({ api, apiUrl, owner }) => {
      const { auth } = createTestAuth(api);
      const session = await signInThroughAdapter(auth, { email: "consent-legacy@example.com" });
      const cookie = session.headers.get("cookie")!;

      await withServer(apiUrl, async (server) => {
        const legacy = await request(server).post(initializePath).set("cookie", cookie).set("origin", origin);
        expect(legacy.status).toBe(200);
        expect(await countsFor(owner, session.userId)).toEqual({ identities: 1, terms: 0, marketing: 0 });

        const marketing = await request(server).get(marketingPath).set("cookie", cookie);
        expect(marketing.body).toEqual({ granted: false, changedAt: null });
      });
    });
  }, 300_000);

  test("수신 동의는 바뀔 때만 켠 줄·끈 줄이 쌓이고 마지막 상태를 읽는다", async () => {
    await withAccountDatabase(async ({ api, apiUrl, owner }) => {
      const { auth } = createTestAuth(api);
      const session = await signInThroughAdapter(auth, { email: "consent-marketing@example.com" });
      const cookie = session.headers.get("cookie")!;

      await withServer(apiUrl, async (server) => {
        await request(server).post(initializePath).set("cookie", cookie).set("origin", origin)
          .send({ termsConsent: { effectiveDate: currentTermsEffectiveDate } });
        expect(await countsFor(owner, session.userId)).toEqual({ identities: 1, terms: 1, marketing: 0 });

        const put = (granted: boolean) => request(server).put(marketingPath)
          .set("cookie", cookie).set("origin", origin).send({ granted });
        const on = await put(true);
        expect(on.status).toBe(200);
        expect(on.body.granted).toBe(true);
        expect((await put(true)).status).toBe(200);
        const off = await put(false);
        expect(off.body.granted).toBe(false);
        expect(off.body.changedAt).not.toBeNull();

        const events = await owner.unsafe(`
          select event.granted from app.marketing_consent_event event
            join app.identity_subject identity on identity.principal_id = event.principal_id
           where identity.subject = '${sqlLiteral(session.userId)}'
           order by event.marketing_consent_event_id
        `);
        expect(events.map((row) => row.granted)).toEqual([true, false]);

        const read = await request(server).get(marketingPath).set("cookie", cookie);
        expect(read.body).toEqual(off.body);

        const foreign = await request(server).put(marketingPath)
          .set("cookie", cookie).set("origin", "https://evil.example").send({ granted: true });
        expect(foreign.status).toBe(403);
        expect((await request(server).put(marketingPath).set("cookie", cookie).set("origin", origin)
          .send({ granted: "yes" })).status).toBe(400);
      });
    });
  }, 300_000);

  test("첫 화면은 처음 본 시각만 남고 다시 불러도 바뀌지 않으며 로그인 없이는 401이다", async () => {
    await withAccountDatabase(async ({ api, apiUrl }) => {
      const { auth } = createTestAuth(api);
      const session = await signInThroughAdapter(auth, { email: "consent-welcome@example.com" });
      const cookie = session.headers.get("cookie")!;

      await withServer(apiUrl, async (server) => {
        expect((await request(server).get(welcomePath)).status).toBe(401);
        // 계정을 만들기 전에는 남길 사람이 없다. 세션은 유효하므로 401이 아니라 403이다.
        expect((await request(server).post(welcomePath).set("cookie", cookie).set("origin", origin)).status).toBe(403);

        await request(server).post(initializePath).set("cookie", cookie).set("origin", origin)
          .send({ termsConsent: { effectiveDate: currentTermsEffectiveDate } });
        const before = await request(server).get(welcomePath).set("cookie", cookie);
        expect(before.body).toEqual({ welcomedAt: null });

        const marked = await request(server).post(welcomePath).set("cookie", cookie).set("origin", origin);
        expect(marked.status).toBe(204);
        const first = await request(server).get(welcomePath).set("cookie", cookie);
        expect(first.body.welcomedAt).not.toBeNull();

        expect((await request(server).post(welcomePath).set("cookie", cookie).set("origin", origin)).status).toBe(204);
        const second = await request(server).get(welcomePath).set("cookie", cookie);
        expect(second.body.welcomedAt).toBe(first.body.welcomedAt);
      });
    });
  }, 300_000);
});
