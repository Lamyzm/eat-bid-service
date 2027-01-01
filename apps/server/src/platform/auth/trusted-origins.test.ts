import { beforeEach, describe, expect, test } from "bun:test";
import { authSchemaOptions, authTableNames } from "@eatbid/db";
import { memoryAdapter } from "better-auth/adapters/memory";
import { createTestAuthOn, openSessionBrowser, signInThroughAdapter, TEST_ORIGIN } from "../../../fixtures/auth-session.fixture";
import { AUTH_BASE_PATH } from "./auth-instance";

// provider는 자기 주소(`baseURL`)의 origin을 목록과 상관없이 받는다. 목록을 보려면 그것과 다른 웹 origin이 있어야 한다.
const OTHER_WEB = "https://admin.example.com";
const EXTENSION = `chrome-extension://${"p".repeat(32)}`;
const OTHER_EXTENSION = `chrome-extension://${"a".repeat(32)}`;

type Row = Record<string, unknown>;
const store: Record<string, Row[]> = Object.fromEntries(Object.values(authTableNames).map((name) => [name, []]));
const { auth } = createTestAuthOn({ adapter: memoryAdapter(store), schemaOptions: authSchemaOptions }, [TEST_ORIGIN, OTHER_WEB, EXTENSION]);
const { sessionConfig: { expiresIn, updateAge }, authCookies } = await auth.$context;
const sessions = () => store[authTableNames.session]!;
const secondsLeft = () => ((sessions()[0]!.expiresAt as Date).getTime() - Date.now()) / 1000;

beforeEach(() => {
  for (const rows of Object.values(store)) rows.length = 0;
});

/** 갱신 창을 1분 넘긴 세션이다. 받아 주기만 하면 연장된다. */
const signInPastWindow = () => signInThroughAdapter(auth, { email: "panel@example.com", expiresInSeconds: expiresIn - updateAge - 60 });

/** provider가 HTTP에 연, 상태를 바꾸는 모든 경로다. 목록을 손으로 적지 않아 provider를 올려 경로가 늘어도 함께 본다. */
function writingPaths(): readonly string[] {
  const endpoints = Object.values(auth.api) as unknown as readonly { readonly path?: string; readonly options: { readonly method: string | readonly string[] } }[];
  return endpoints
    .filter(({ path, options }) => path !== undefined && [options.method].flat().includes("POST"))
    .map(({ path }) => path!.replace(/:\w+/gu, "x"));
}

describe("인증 provider가 받는 origin", () => {
  test("허용 목록의 확장은 세션 확인의 답이 권하면 저장된 만료와 세션 쿠키 수명을 함께 늘린다", async () => {
    const signedIn = await signInPastWindow();
    const check = openSessionBrowser(auth, signedIn, EXTENSION);

    expect((await check("GET")).answer?.needsRefresh).toBe(true);
    const renewed = await check("POST");

    expect(secondsLeft()).toBeGreaterThan(expiresIn - 60);
    expect(renewed.issuedMaxAges.get(authCookies.sessionToken.name)).toBe(expiresIn);
    // 늘어난 뒤에는 권하지 않으므로 같은 날 패널을 다시 열어도 확장이 갱신을 보내지 않는다. 사본 쿠키로 답하면 `needsRefresh` 칸 자체가 없어
    // 저장소의 판정을 볼 수 없으므로, 사본이 없는 브라우저로 묻는다.
    expect((await openSessionBrowser(auth, signedIn, EXTENSION)("GET")).answer?.needsRefresh).toBe(false);
  });

  test("허용 목록에 없는 확장의 갱신은 403이고 저장된 만료가 그대로다", async () => {
    const signedIn = await signInPastWindow();
    const before = structuredClone(sessions());

    const refused = await openSessionBrowser(auth, signedIn, OTHER_EXTENSION)("POST");

    expect(refused.status).toBe(403);
    expect(refused.issuedMaxAges.size).toBe(0);
    expect(sessions()).toEqual(before);
  });

  test("확장은 세션 갱신 말고는 상태를 바꾸는 provider 경로를 하나도 쓰지 못한다", async () => {
    const signedIn = await signInPastWindow();
    const statuses = new Map<string, number>();
    for (const path of writingPaths()) {
      const response = await auth.handler(new Request(`${TEST_ORIGIN}${AUTH_BASE_PATH}${path}`, {
        method: "POST",
        headers: { origin: EXTENSION, cookie: signedIn.headers.get("cookie")!, "content-type": "application/json", "cf-connecting-ip": "203.0.113.20" },
        body: "{}",
      }));
      await response.arrayBuffer();
      statuses.set(path, response.status);
    }

    expect(statuses.get("/get-session")).toBe(200);
    statuses.delete("/get-session");
    expect(statuses.has("/sign-out")).toBe(true);
    expect([...statuses].filter(([, status]) => status !== 403)).toEqual([]);
  });

  test("웹 화면의 origin은 세션 갱신이 아닌 경로에서도 받는다", async () => {
    const signedIn = await signInPastWindow();

    const response = await auth.handler(new Request(`${TEST_ORIGIN}${AUTH_BASE_PATH}/sign-out`, {
      method: "POST",
      headers: { origin: OTHER_WEB, cookie: signedIn.headers.get("cookie")!, "content-type": "application/json", "cf-connecting-ip": "203.0.113.20" },
      body: "{}",
    }));

    expect(response.status).toBe(200);
    expect(sessions()).toEqual([]);
  });
});
