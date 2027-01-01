import { beforeEach, describe, expect, test } from "bun:test";
import { authSchemaOptions, authTableNames } from "@eatbid/db";
import { memoryAdapter } from "better-auth/adapters/memory";
import { createTestAuthOn, openSessionBrowser, signInThroughAdapter } from "../../../fixtures/auth-session.fixture";

type Row = Record<string, unknown>;
const store: Record<string, Row[]> = Object.fromEntries(Object.values(authTableNames).map((name) => [name, []]));
const { auth } = createTestAuthOn({ adapter: memoryAdapter(store), schemaOptions: authSchemaOptions });
const { sessionConfig: { expiresIn, updateAge }, authCookies } = await auth.$context;
const sessions = () => store[authTableNames.session]!;
const secondsLeft = () => ((sessions()[0]!.expiresAt as Date).getTime() - Date.now()) / 1000;

beforeEach(() => {
  for (const rows of Object.values(store)) rows.length = 0;
});

/** 만료까지 남은 시간이 갱신 창에서 `offset`초 떨어진 세션으로 로그인한 브라우저다. 음수면 창을 넘긴 세션이다. */
async function browserPastWindowBy(offset: number) {
  const signedIn = await signInThroughAdapter(auth, { email: "browser@example.com", expiresInSeconds: expiresIn - updateAge + offset });
  return openSessionBrowser(auth, signedIn);
}

describe("브라우저가 이어 부르는 세션 확인과 갱신", () => {
  test("갱신 창을 넘긴 세션은 GET이 심은 사본을 들고 보낸 POST에서 저장된 만료와 세션 쿠키 수명이 함께 늘어난다", async () => {
    const check = await browserPastWindowBy(-60);

    const read = await check("GET");
    expect(read.answer?.needsRefresh).toBe(true);
    // GET이 사본을 심지 않으면 아래 POST는 사본 없이 저장소를 읽어, 이 시험이 아무것도 확인하지 않는다.
    expect(read.issuedMaxAges.get(authCookies.sessionData.name)).toBeGreaterThan(0);
    expect(secondsLeft()).toBeLessThan(expiresIn - updateAge);

    const refreshed = await check("POST");
    expect(secondsLeft()).toBeGreaterThan(expiresIn - 60);
    expect(refreshed.issuedMaxAges.get(authCookies.sessionToken.name)).toBe(expiresIn);
    expect(refreshed.answer?.session.expiresAt).toBe((sessions()[0]!.expiresAt as Date).toISOString());
    // 다음 확인은 늘어난 세션을 보므로 화면이 갱신을 되풀이하지 않는다.
    expect((await check("GET")).answer?.needsRefresh ?? false).toBe(false);
  });

  test("갱신 창을 넘기지 않은 세션은 POST를 보내도 저장된 만료와 세션 쿠키가 그대로다", async () => {
    const check = await browserPastWindowBy(60);
    const before = structuredClone(sessions());

    expect((await check("GET")).answer?.needsRefresh).toBe(false);
    const posted = await check("POST");

    expect(posted.answer).not.toBeNull();
    expect(posted.issuedMaxAges.has(authCookies.sessionToken.name)).toBe(false);
    expect(sessions()).toEqual(before);
  });

  test("회수된 세션은 GET에서만 사본이 살아 있는 동안 통과하고 POST에서는 로그인이 아니다", async () => {
    const check = await browserPastWindowBy(-60);
    await check("GET");
    sessions().length = 0;

    expect((await check("GET")).answer).not.toBeNull();
    const posted = await check("POST");

    expect(posted.answer).toBeNull();
    expect(posted.issuedMaxAges.get(authCookies.sessionToken.name)).toBe(0);
  });
});
