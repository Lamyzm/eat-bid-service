import { describe, expect, test } from "bun:test";
import request from "supertest";
import {
  accountLabelSchema,
  currentTermsEffectiveDate,
  currentSessionV1ResponseSchema,
  meV1Operations,
  sessionV1Operations,
} from "@eatbid/contracts";
import { createApp } from "../bootstrap/create-app";
import { SESSION_PATH } from "../platform/auth/auth-instance";
import { parseEnvironment } from "../platform/config/environment";
import { withAccountDatabase } from "../../fixtures/account.fixture";
import {
  createBareAccount,
  createTestAuth,
  signInThroughAdapter,
  sqlLiteral,
  testAuthSecret,
} from "../../fixtures/auth-session.fixture";

const origin = "http://localhost:3000";
const extensionOrigin = `chrome-extension://${"p".repeat(32)}`;
const sessionPath = sessionV1Operations.getCurrentSession.buildPath({ path: undefined });
const initializePath = meV1Operations.initializeCurrentAccount.buildPath({ path: undefined });
const businessesPath = meV1Operations.listMyBusinesses.buildPath({ path: undefined });
const locationPath = (businessId: string) =>
  meV1Operations.setMyBusinessLocation.buildPath({ path: { businessId } });
const publishedBusinessNumber = "1248100998";

function environmentFor(databaseUrl: string, withAuth: boolean) {
  return parseEnvironment({
    NODE_ENV: "test",
    PORT: "0",
    CORS_ORIGINS: `${origin},${extensionOrigin}`,
    DATABASE_URL: databaseUrl,
    ...(withAuth
      ? {
        BETTER_AUTH_SECRET: testAuthSecret,
        BETTER_AUTH_URL: origin,
        GOOGLE_CLIENT_ID: "test-client-id",
        GOOGLE_CLIENT_SECRET: "test-client-secret",
      }
      : {}),
  });
}

async function withServer<A>(
  databaseUrl: string,
  withAuth: boolean,
  work: (server: Awaited<ReturnType<Awaited<ReturnType<typeof createApp>>["listen"]>>) => Promise<A>,
): Promise<A> {
  const runtime = await createApp({
    environment: environmentFor(databaseUrl, withAuth),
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

function expectPrivateResponse(response: { headers: Record<string, string> }): void {
  // 개인 응답은 성공이든 실패든 공유 캐시에 남으면 안 된다. guard가 끊는 401·403에도 같은 헤더가 있어야 한다.
  expect(response.headers["cache-control"]).toBe("private, no-store");
  const vary = (response.headers["vary"] ?? "").toLowerCase();
  expect(vary).toContain("cookie");
}

function expectVaryKeepsOrigin(response: { headers: Record<string, string> }): void {
  // CORS가 붙인 `Vary: Origin`을 덮어쓰면 origin마다 달라지는 응답이 공유 캐시에서 섞인다.
  const vary = (response.headers["vary"] ?? "").toLowerCase();
  expect(vary).toContain("origin");
  expect(vary).toContain("cookie");
}

describe("계정 HTTP 경계", () => {
  test("미로그인과 초기화 미완료를 다른 상태로 돌려주고 조회가 DB를 바꾸지 않는다", async () => {
    await withAccountDatabase(async ({ api, apiUrl, owner }) => {
      const { auth } = createTestAuth(api);
      const session = await signInThroughAdapter(auth, { email: "http-uninit@example.com" });

      await withServer(apiUrl, true, async (server) => {
        const anonymous = await request(server).get(sessionPath).set("origin", origin);
        expect(anonymous.status).toBe(200);
        expect(anonymous.body).toEqual({ state: "unauthenticated" });
        expectPrivateResponse(anonymous);
        expectVaryKeepsOrigin(anonymous);

        const before = await owner.unsafe(`select count(*)::int as total from app.principal`);
        const uninitialized = await request(server).get(sessionPath)
          .set("cookie", session.headers.get("cookie")!);
        expect(uninitialized.status).toBe(200);
        expect(uninitialized.body.state).toBe("uninitialized");
        expect(uninitialized.body.account.maskedEmail).toBe("h***@example.com");
        // 안전해야 할 GET이 계정을 만들면 둘러보기만 한 사용자에게도 빈 워크스페이스가 쌓인다.
        expect(await owner.unsafe(`select count(*)::int as total from app.principal`)).toEqual(before);

        const listed = await request(server).get(businessesPath)
          .set("cookie", session.headers.get("cookie")!);
        // 세션은 유효하지만 초기화가 끝나지 않았다. 재로그인이 답이 아니므로 401이 아니라 403이다.
        expect(listed.status).toBe(403);
        expectPrivateResponse(listed);
      });
    });
  }, 300_000);

  test("신뢰하지 않는 Origin의 상태 변경을 거부하고 허용된 Origin만 초기화한다", async () => {
    await withAccountDatabase(async ({ api, apiUrl }) => {
      const { auth } = createTestAuth(api);
      const session = await signInThroughAdapter(auth, { email: "http-origin@example.com" });
      const cookie = session.headers.get("cookie")!;

      await withServer(apiUrl, true, async (server) => {
        const missingOrigin = await request(server).post(initializePath).set("cookie", cookie);
        const foreignOrigin = await request(server).post(initializePath)
          .set("cookie", cookie).set("origin", "https://evil.example");
        expect(missingOrigin.status).toBe(403);
        expect(foreignOrigin.status).toBe(403);
        expectPrivateResponse(foreignOrigin);

        const initialized = await request(server).post(initializePath)
          .set("cookie", cookie).set("origin", origin)
          .send({
            termsEffectiveDate: currentTermsEffectiveDate,
            contactName: "홍길동",
            phoneNumber: "010-0000-0000",
            businessNumber: "9000000016",
          });
        expect(initialized.status).toBe(200);
        expect(initialized.body.workspace.role).toBe("owner");

        const active = await request(server).get(sessionPath).set("cookie", cookie);
        expect(active.body.state).toBe("active");
        expect(active.body.principalId).toBe(initialized.body.principalId);
      });
    });
  }, 300_000);

  test("owner만 사업자를 등록하고 member는 403이며 중복은 409다", async () => {
    await withAccountDatabase(async ({ api, apiUrl, owner }) => {
      const { auth } = createTestAuth(api);
      const ownerSession = await signInThroughAdapter(auth, { email: "http-owner@example.com" });
      const memberSession = await signInThroughAdapter(auth, { email: "http-member@example.com" });
      const ownerCookie = ownerSession.headers.get("cookie")!;
      const memberCookie = memberSession.headers.get("cookie")!;
      const { workspace } = await createBareAccount(api, ownerSession.userId);
      await createBareAccount(api, memberSession.userId);

      await withServer(apiUrl, true, async (server) => {
        const workspaceId = workspace.workspaceId.toString(10);
        // 같은 워크스페이스의 member로 만든다. 화면에서 버튼만 감추면 클라이언트가 그대로 통과한다.
        await owner.unsafe(`
          insert into app.workspace_membership (workspace_id, principal_id, role)
          select ${sqlLiteral(workspaceId)}, principal_id, 'member'
          from app.identity_subject where subject = '${sqlLiteral(memberSession.userId)}';
          update app.principal_default_workspace
          set workspace_id = ${sqlLiteral(workspaceId)}
          where principal_id = (
            select principal_id from app.identity_subject where subject = '${sqlLiteral(memberSession.userId)}'
          );
        `);

        const registered = await request(server).post(businessesPath)
          .set("cookie", ownerCookie).set("origin", origin)
          .send({ businessNumber: "124-81-00998" });
        const duplicate = await request(server).post(businessesPath)
          .set("cookie", ownerCookie).set("origin", origin)
          .send({ businessNumber: publishedBusinessNumber });
        const byMember = await request(server).post(businessesPath)
          .set("cookie", memberCookie).set("origin", origin)
          .send({ businessNumber: "220-81-62517" });
        const malformed = await request(server).post(businessesPath)
          .set("cookie", ownerCookie).set("origin", origin)
          .send({ businessNumber: "124-81-00997" });

        expect(registered.status).toBe(201);
        // 사용자 표기를 canonical 숫자로 정규화해 저장한다.
        expect(registered.body.business.businessNumber).toBe(publishedBusinessNumber);
        expect(registered.body.business.supplier).toEqual({
          kind: "linked",
          supplierPartyId: "9007199254740995",
        });
        expect(duplicate.status).toBe(409);
        expect(byMember.status).toBe(403);
        // 검증번호 오류는 형식 실패이지 소유 실패가 아니다.
        expect(malformed.status).toBe(400);

        const memberList = await request(server).get(businessesPath).set("cookie", memberCookie);
        expect(memberList.status).toBe(200);
        expect(memberList.body.businesses).toHaveLength(1);
      });
    });
  }, 300_000);

  test("서로 다른 계정의 같은 URL 응답이 섞이지 않고 타 워크스페이스 등록은 403이다", async () => {
    await withAccountDatabase(async ({ api, apiUrl }) => {
      const { auth } = createTestAuth(api);
      const first = await signInThroughAdapter(auth, { email: "http-first@example.com" });
      const second = await signInThroughAdapter(auth, { email: "http-second@example.com" });
      const firstCookie = first.headers.get("cookie")!;
      const secondCookie = second.headers.get("cookie")!;
      await createBareAccount(api, first.userId);
      await createBareAccount(api, second.userId);

      await withServer(apiUrl, true, async (server) => {
        const mine = await request(server).post(businessesPath)
          .set("cookie", firstCookie).set("origin", origin)
          .send({ businessNumber: publishedBusinessNumber });
        const businessId = mine.body.business.businessId;

        const firstList = await request(server).get(businessesPath).set("cookie", firstCookie);
        const secondList = await request(server).get(businessesPath).set("cookie", secondCookie);
        expect(firstList.body.businesses).toHaveLength(1);
        expect(secondList.body.businesses).toEqual([]);
        expectPrivateResponse(firstList);

        const stranger = await request(server).put(locationPath(businessId))
          .set("cookie", secondCookie).set("origin", origin)
          .send({ addressText: "남의 사업장" });
        const missing = await request(server).put(locationPath("9223372036854775807"))
          .set("cookie", firstCookie).set("origin", origin)
          .send({ addressText: "없는 등록" });
        const saved = await request(server).put(locationPath(businessId))
          .set("cookie", firstCookie).set("origin", origin)
          .send({ addressText: "  서울특별시 중구 세종대로 110  " });
        const cleared = await request(server).delete(locationPath(businessId))
          .set("cookie", firstCookie).set("origin", origin);

        expect(stranger.status).toBe(403);
        expect(missing.status).toBe(404);
        expect(saved.status).toBe(200);
        expect(saved.body.business.location.addressText).toBe("서울특별시 중구 세종대로 110");
        expect(cleared.status).toBe(200);
        expect(cleared.body.business.location).toBeNull();
      });
    });
  }, 300_000);

  test("계약 상한을 넘는 provider 표시 이름과 공백 이름이 정상 세션 응답을 깨지 않는다", async () => {
    await withAccountDatabase(async ({ api, apiUrl }) => {
      const { auth } = createTestAuth(api);
      const displayNameLimit = accountLabelSchema.shape.displayName.unwrap().maxLength!;
      // provider도 저장 열도 이름 길이를 제한하지 않는다. 사용자가 Google 프로필에 적을 수 있는 값이다.
      const providerName = "가".repeat(displayNameLimit * 2);
      const long = await signInThroughAdapter(auth, {
        email: "http-long-name@example.com",
        name: providerName,
      });
      const blank = await signInThroughAdapter(auth, {
        email: "http-blank-name@example.com",
        name: "   ",
      });

      await withServer(apiUrl, true, async (server) => {
        const longResponse = await request(server).get(sessionPath)
          .set("cookie", long.headers.get("cookie")!);
        const blankResponse = await request(server).get(sessionPath)
          .set("cookie", blank.headers.get("cookie")!);

        // 응답 경계는 계약 위반을 500으로 fail-closed한다. 정상 로그인이 온보딩 전에 그렇게 끝나면 안 된다.
        expect(longResponse.status).toBe(200);
        expect(currentSessionV1ResponseSchema.safeParse(longResponse.body).success).toBe(true);
        expect(longResponse.body.state).toBe("uninitialized");
        expect(longResponse.body.account.displayName).not.toBe(providerName);
        expect(longResponse.body.account.displayName.startsWith("가가가")).toBe(true);

        expect(blankResponse.status).toBe(200);
        // 공백만 남은 이름은 빈 문자열이 아니라 표시할 이름이 없는 상태다.
        expect(blankResponse.body.account.displayName).toBeNull();
      });
    });
  }, 300_000);

  test("허용 목록의 확장은 배포와 같은 조립에서도 로그인을 연장하고 목록에 없는 확장은 못 한다", async () => {
    await withAccountDatabase(async ({ api, apiUrl, owner }) => {
      const { auth } = createTestAuth(api);
      const { expiresIn, updateAge } = (await auth.$context).sessionConfig;
      const session = await signInThroughAdapter(auth, { email: "http-renewal@example.com", expiresInSeconds: expiresIn - updateAge - 60 });
      const secondsLeft = async () => {
        const [row] = await owner.unsafe(`select extract(epoch from "expiresAt" - now())::int as seconds from app.auth_session`);
        return Number(row!.seconds);
      };

      await withServer(apiUrl, true, async (server) => {
        const renewFrom = async (from: string) =>
          (await request(server).post(SESSION_PATH).set("cookie", session.headers.get("cookie")!).set("origin", from).send({})).status;

        expect(await renewFrom(`chrome-extension://${"a".repeat(32)}`)).toBe(403);
        expect(await secondsLeft()).toBeLessThan(expiresIn - updateAge);
        expect(await renewFrom(extensionOrigin)).toBe(200);
        expect(await secondsLeft()).toBeGreaterThan(expiresIn - 60);
      });
    });
  }, 300_000);

  test("인증을 켜지 않은 배포는 세션 조회를 200 미로그인으로 위장하지 않는다", async () => {
    await withAccountDatabase(async ({ apiUrl }) => {
      await withServer(apiUrl, false, async (server) => {
        const response = await request(server).get(sessionPath);
        const provider = await request(server).get(SESSION_PATH);

        expect(response.status).toBe(503);
        expect(response.body.code).toBe("DEPENDENCY_UNAVAILABLE");
        expectPrivateResponse(response);
        // 경로가 없는 것이 아니라 의존성이 없다. 404로 두면 배포 설정 누락이 오래 숨는다.
        expect(provider.status).toBe(503);
      });
    });
  }, 300_000);
});
