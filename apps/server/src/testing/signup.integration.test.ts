// docker PostgreSQL이 필요한 통합 시험이다. 가입할 때 받은 네 가지(약관 동의, 이름, 전화번호, 사업자등록번호)가 계정과 함께 생기거나 함께 생기지
// 않는지, 틀린 칸을 알려 주는지, 이름과 번호가 로그·운영 알림으로 새지 않는지를 실제 migration DB·실제 Nest·실제 서명 세션 위에서 고정한다(#1090, ADR 0144).
import { describe, expect, test } from "bun:test";
import { drizzle } from "drizzle-orm/postgres-js";
import request from "supertest";
import { currentTermsEffectiveDate, meV1Operations } from "@eatbid/contracts";

import { withAccountDatabase } from "../../fixtures/account.fixture";
import { createBareAccount, createTestAuth, signInThroughAdapter, sqlLiteral, testAuthSecret } from "../../fixtures/auth-session.fixture";
import { createApp } from "../bootstrap/create-app";
import { DrizzleContactRepository } from "../modules/account/infrastructure/drizzle/drizzle-contact-repository";
import { parseEnvironment } from "../platform/config/environment";

const origin = "http://localhost:3000";
const initializePath = meV1Operations.initializeCurrentAccount.buildPath({ path: undefined });

/** 모두 지어낸 값이다. 사업자등록번호는 검증번호만 맞는 합성 번호다. */
const signup = {
  termsEffectiveDate: currentTermsEffectiveDate,
  contactName: "홍길동",
  phoneNumber: "01099990000",
  businessNumber: "900-00-00016",
};
const storedPhoneNumber = "010-9999-0000";
/** 로그 한 줄에라도 나오면 안 되는 표기다. */
const personalTexts = ["홍길동", "01099990000", storedPhoneNumber, "9000000016", "900-00-00016"];

type Server = Awaited<ReturnType<Awaited<ReturnType<typeof createApp>>["listen"]>>;
type Owner = { unsafe: (query: string) => Promise<Array<Record<string, unknown>>> };

async function withServer(databaseUrl: string, work: (server: Server) => Promise<void>): Promise<string> {
  const lines: string[] = [];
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
    logWriter: (line) => lines.push(line),
    databaseReadiness: { isReady: () => Promise.resolve(true) },
  });
  const server = await runtime.listen(0, "127.0.0.1");
  try {
    await work(server);
  } finally {
    await runtime.shutdown();
  }
  return lines.join("\n");
}

function initialize(server: Server, cookie: string, body?: object) {
  const pending = request(server).post(initializePath).set("cookie", cookie).set("origin", origin);
  return body === undefined ? pending : pending.send(body);
}

/** 가입이 쓰는 표마다의 행 수다. 시험마다 빈 DB에서 시작하므로 다른 계정이 섞이지 않는다. */
async function rowCounts(owner: Owner): Promise<Record<string, unknown>> {
  const [row] = await owner.unsafe(`
    select
      (select count(*)::int from app.principal) as principals,
      (select count(*)::int from app.identity_subject) as identities,
      (select count(*)::int from app.workspace) as workspaces,
      (select count(*)::int from app.terms_consent) as consents,
      (select count(*)::int from app.workspace_contact_phone) as contacts,
      (select count(*)::int from app.registered_business) as businesses,
      (select count(*)::int from app.operator_event) as events
  `);
  return row ?? {};
}

const nothing = { principals: 0, identities: 0, workspaces: 0, consents: 0, contacts: 0, businesses: 0, events: 0 };
const bareAccount = { ...nothing, principals: 1, identities: 1, workspaces: 1 };
const fullAccount = { principals: 1, identities: 1, workspaces: 1, consents: 1, contacts: 1, businesses: 1, events: 1 };

describe("가입 정보를 받는 계정 만들기", () => {
  test("계정·약관 동의·연락처·사업장·새 고객 알림이 함께 생기고, 동시에 여러 번 눌러도 한 벌이다", async () => {
    await withAccountDatabase(async ({ api, apiUrl, owner }) => {
      const { auth } = createTestAuth(api);
      const session = await signInThroughAdapter(auth, { email: "signup-new@example.com" });
      const cookie = session.headers.get("cookie")!;

      const logs = await withServer(apiUrl, async (server) => {
        const responses = await Promise.all([1, 2, 3].map(() => initialize(server, cookie, signup)));
        expect(responses.map(({ status }) => status)).toEqual([200, 200, 200]);
        expect(new Set(responses.map(({ body }) => body.principalId)).size).toBe(1);
        expect(await rowCounts(owner)).toEqual(fullAccount);

        const { principalId, workspace: { workspaceId } } = responses[0]!.body as { principalId: string; workspace: { workspaceId: string } };
        const [consent] = await owner.unsafe(`
          select principal_id::text as principal_id, to_char(terms_effective_date, 'YYYY-MM-DD') as effective_date, consented_at is not null as dated
          from app.terms_consent
        `);
        expect(consent).toEqual<object>({ principal_id: principalId, effective_date: currentTermsEffectiveDate, dated: true });

        // 운영자가 이용권을 열기 전에 전화할 재료다. 번호는 저장 꼴(하이픈)로, 이름은 넣은 그대로 읽힌다.
        const contacts = new DrizzleContactRepository(drizzle({ client: api }));
        expect(await contacts.readCustomerContact(BigInt(workspaceId))).toEqual({ phoneNumber: storedPhoneNumber, contactName: "홍길동" });

        const listed = await request(server).get(meV1Operations.listMyBusinesses.buildPath({ path: undefined })).set("cookie", cookie);
        expect((listed.body.businesses as { businessNumber: string }[]).map(({ businessNumber }) => businessNumber)).toEqual(["9000000016"]);

        // 알림으로 나가는 사건에는 사업자등록번호 앞 세 자리만 있다.
        const [event] = await owner.unsafe(`select to_jsonb(event) as facts from app.operator_event event`);
        expect(event?.facts).toMatchObject({ kind: "customer_registered", business_number_prefix: "900" });
        for (const text of personalTexts) expect(JSON.stringify(event)).not.toContain(text);

        // 이미 있는 계정은 다른 값을 들고 와도 그대로다. 다시 부르는 일은 복구 경로라 그사이 바꾼 값을 덮으면 안 된다.
        const again = await initialize(server, cookie, { ...signup, contactName: "다른 이름", phoneNumber: "010-1111-0000" });
        expect([again.status, again.body.principalId]).toEqual([200, principalId]);
        expect(await contacts.readCustomerContact(BigInt(workspaceId))).toEqual({ phoneNumber: storedPhoneNumber, contactName: "홍길동" });
        expect(await rowCounts(owner)).toEqual(fullAccount);

        // 같은 사업자등록번호가 다른 계정에 있어도 막지 않는다. 운영자가 화면에서 본다(#473).
        const other = await signInThroughAdapter(auth, { email: "signup-same-number@example.com" });
        expect((await initialize(server, other.headers.get("cookie")!, signup)).status).toBe(200);
        expect(await rowCounts(owner)).toMatchObject({ principals: 2, consents: 2, contacts: 2, businesses: 2, events: 2 });
      });
      for (const text of personalTexts) expect(logs).not.toContain(text);
    });
  }, 300_000);

  test("빠지거나 꼴이 틀린 칸은 칸 이름을 짚은 400이고, 옛 약관 동의는 409이며, 아무것도 만들지 않는다", async () => {
    await withAccountDatabase(async ({ api, apiUrl, owner }) => {
      const { auth } = createTestAuth(api);
      const session = await signInThroughAdapter(auth, { email: "signup-invalid@example.com" });
      const cookie = session.headers.get("cookie")!;
      const { contactName: _name, ...withoutName } = signup;
      const cases: ReadonlyArray<readonly [object, readonly string[] | undefined]> = [
        [{}, ["termsEffectiveDate", "contactName", "phoneNumber", "businessNumber"]],
        [withoutName, ["contactName"]],
        [{ ...signup, contactName: "   " }, ["contactName"]],
        [{ ...signup, phoneNumber: "010-99" }, ["phoneNumber"]],
        [{ ...signup, businessNumber: "900-00-00017" }, ["businessNumber"]],
        [{ ...signup, termsEffectiveDate: "2026/12/10" }, ["termsEffectiveDate"]],
        [{ ...signup, phoneNumber: "", businessNumber: "" }, ["phoneNumber", "businessNumber"]],
        // 칸으로 짚을 수 없는 요청이다. 보낸 key를 되돌려 주지 않는다.
        [{ ...signup, marketingConsent: true }, undefined],
      ];

      const logs = await withServer(apiUrl, async (server) => {
        for (const [body, invalidFields] of cases) {
          const response = await initialize(server, cookie, body);
          expect([response.status, response.body.code, response.body.invalidFields]).toEqual([400, "VALIDATION_ERROR", invalidFields]);
          const contract = meV1Operations.initializeCurrentAccount.problemResponses[400].schema;
          expect(contract.safeParse(response.body).success).toBe(true);
        }
        const stale = await initialize(server, cookie, { ...signup, termsEffectiveDate: "2026-01-01" });
        expect([stale.status, stale.body.code]).toEqual([409, "CONFLICT"]);
        expect(await rowCounts(owner)).toEqual(nothing);

        // 고쳐서 다시 보내면 그 자리에서 만들어진다.
        expect((await initialize(server, cookie, signup)).status).toBe(200);
        expect(await rowCounts(owner)).toEqual(fullAccount);
      });
      for (const text of [...personalTexts, "010-99", "900-00-00017"]) expect(logs).not.toContain(text);
    });
  }, 300_000);

  test("마지막 단계인 사업장 등록이 실패하면 계정·동의·연락처도 남지 않고, 오류 원문의 이름과 번호가 응답·로그에 나오지 않는다", async () => {
    await withAccountDatabase(async ({ api, apiUrl, owner }) => {
      const { auth } = createTestAuth(api);
      const session = await signInThroughAdapter(auth, { email: "signup-rollback@example.com" });
      const cookie = session.headers.get("cookie")!;
      // 앞 단계가 모두 쓰인 뒤에 실패하고, DB 오류 원문에 개인정보가 들어 있는 가장 나쁜 경우를 만든다.
      await owner.unsafe(`
        create function app.fail_signup() returns trigger language plpgsql as $$
        begin
          raise exception 'failed for %', (select string_agg(contact_name || ' ' || phone_number || ' ' || new.business_number, ',') from app.workspace_contact_phone)
            using detail = new.business_number;
        end $$;
        create trigger fail_signup before insert on app.registered_business for each row execute function app.fail_signup();
      `);

      const logs = await withServer(apiUrl, async (server) => {
        const failed = await initialize(server, cookie, signup);
        expect([failed.status, failed.body.code]).toEqual([503, "DEPENDENCY_UNAVAILABLE"]);
        for (const text of personalTexts) expect(failed.text).not.toContain(text);
        expect(await rowCounts(owner)).toEqual(nothing);

        await owner.unsafe(`drop trigger fail_signup on app.registered_business`);
        expect((await initialize(server, cookie, signup)).status).toBe(200);
        expect(await rowCounts(owner)).toEqual(fullAccount);
      });
      expect(logs).toContain("DEPENDENCY_UNAVAILABLE");
      // 원인 사슬이 로그까지 갔는데도 원문이 없어야 뜻이 있는 확인이다.
      expect(logs).toContain("AccountDependencyUnavailable");
      for (const text of personalTexts) expect(logs).not.toContain(text);
    });
  }, 300_000);

  test("본문 없이 부르는 옛 화면은 지금처럼 계정만 만들고, 이미 있는 계정에는 뒤늦은 가입 정보를 쓰지 않는다", async () => {
    await withAccountDatabase(async ({ api, apiUrl, owner }) => {
      const { auth } = createTestAuth(api);
      const legacy = await signInThroughAdapter(auth, { email: "signup-legacy@example.com" });
      const cookie = legacy.headers.get("cookie")!;

      await withServer(apiUrl, async (server) => {
        const created = await initialize(server, cookie);
        expect(created.status).toBe(200);
        expect(await rowCounts(owner)).toEqual(bareAccount);

        for (const body of [undefined, signup, { ...signup, termsEffectiveDate: "2026-01-01" }]) {
          const again = await initialize(server, cookie, body);
          expect([again.status, again.body]).toEqual([200, created.body]);
        }
        expect(await rowCounts(owner)).toEqual(bareAccount);

        // 가입 명령이 아니라 옛 방식으로 만든 계정도 이름 없이 그대로 쓴다.
        const old = await signInThroughAdapter(auth, { email: "signup-old@example.com" });
        const { principalId } = await createBareAccount(api, old.userId);
        expect((await initialize(server, old.headers.get("cookie")!)).body.principalId).toBe(principalId.toString(10));
      });
      const [identity] = await owner.unsafe(`select count(*)::int as total from app.identity_subject where subject = '${sqlLiteral(legacy.userId)}'`);
      expect(identity?.total).toBe(1);
    });
  }, 300_000);
});
