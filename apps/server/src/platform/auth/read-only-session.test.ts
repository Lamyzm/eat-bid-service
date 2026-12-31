import { afterAll, beforeAll, beforeEach, describe, expect, test } from "bun:test";
import { internalOperations } from "@eatbid/contracts";
import { authSchemaOptions, authTableNames } from "@eatbid/db";
import { systemClock, Temporal, type Clock } from "@eatbid/domain";
import { memoryAdapter } from "better-auth/adapters/memory";
import express from "express";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import { signInThroughAdapter } from "../../../fixtures/auth-session.fixture";
import { parseEnvironment } from "../config/environment";
import { LoggingModule } from "../logging/logging.module";
import { AUTH_BASE_PATH, createAuthInstance, type AuthInstance } from "./auth-instance";
import { createAuthTransportMount } from "./auth-transport";
import { createBetterAuthSessionAuthenticator } from "./better-auth-session-authenticator";
import { mountSpeedProbeTransport } from "./speed-probe-transport";

const WEB_ORIGIN = "http://localhost:3000";
const TOKEN = "speed-probe-token-".padEnd(40, "x");
const PROBE_USER = "speed-probe";
const SESSION_READ = `${AUTH_BASE_PATH}/get-session`;

type Row = Record<string, unknown>;
const store: Record<string, Row[]> = Object.fromEntries(Object.values(authTableNames).map((name) => [name, []]));
const sessions = () => store[authTableNames.session]!;

const lines: string[] = [];
let auth: AuthInstance;
let server: Server;
let origin: string;
let subject: () => Promise<string | null>;
let token: string | null;

function clockAhead(minutes: number): Clock {
  return { now: () => Temporal.Now.instant().add({ minutes }) };
}

beforeAll(async () => {
  const environment = parseEnvironment({
    NODE_ENV: "test",
    DATABASE_URL: "postgres://eatbid_api:unused@127.0.0.1:1/unused",
    BETTER_AUTH_SECRET: "t".repeat(48),
    BETTER_AUTH_URL: WEB_ORIGIN,
    GOOGLE_CLIENT_ID: "client-id",
    GOOGLE_CLIENT_SECRET: "client-secret",
  });
  const logger = LoggingModule.create(environment, systemClock, (line) => { lines.push(line); });
  auth = createAuthInstance({
    environment: environment.auth!,
    database: { adapter: memoryAdapter(store), schemaOptions: authSchemaOptions },
    trustedOrigins: [WEB_ORIGIN],
    logger,
  });
  const application = express();
  createAuthTransportMount(auth, logger)(application);
  mountSpeedProbeTransport(application, { auth, token: TOKEN, findSubject: () => subject(), logger });
  const disabled = express();
  mountSpeedProbeTransport(disabled, { auth, token: null, findSubject: () => subject(), logger });
  application.use("/disabled", disabled);
  server = await new Promise<Server>((resolve) => {
    const listening = application.listen(0, "127.0.0.1", () => resolve(listening));
  });
  origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});

afterAll(async () => {
  // 본문을 읽지 않은 응답의 연결이 남아 있으면 `close`가 끝나지 않는다.
  server.closeAllConnections();
  await new Promise((resolve) => server.close(resolve));
});

beforeEach(() => {
  for (const rows of Object.values(store)) rows.length = 0;
  lines.length = 0;
  token = TOKEN;
  subject = () => Promise.resolve(PROBE_USER);
  const now = new Date();
  store[authTableNames.user]!.push({
    id: PROBE_USER, name: "화면 속도 점검", email: "speed-probe@eatbid.invalid", emailVerified: false, createdAt: now, updatedAt: now,
  });
});

function requestSession(prefix = ""): Promise<Response> {
  return fetch(`${origin}${prefix}${internalOperations.issueSpeedProbeSession.path}`, {
    method: "POST",
    headers: token === null ? {} : { authorization: `Bearer ${token}` },
  });
}

/** 응답이 내준 쿠키를 그대로 담은 다음 요청의 쿠키 헤더다. */
function cookieOf(response: Response): string {
  return response.headers.getSetCookie().map((cookie) => cookie.split(";")[0]!).join("; ");
}

/** 세션 사본을 뺀 쿠키다. 이렇게 보내면 provider가 저장소의 세션을 다시 읽는다. */
function withoutCopy(cookie: string): string {
  return cookie.split("; ").filter((part) => !part.includes("session_data") && !part.includes("dont_remember")).join("; ");
}

async function issuedCookie(): Promise<string> {
  const response = await requestSession();
  expect(response.status).toBe(204);
  return cookieOf(response);
}

function call(method: string, path: string, cookie: string | null): Promise<Response> {
  const body = method === "GET" || method === "HEAD" ? {} : { body: "{}" };
  return fetch(`${origin}${path}`, {
    method,
    redirect: "manual",
    headers: { "content-type": "application/json", origin: WEB_ORIGIN, ...(cookie === null ? {} : { cookie }) },
    ...body,
  });
}

/** provider가 HTTP에 연 모든 경로다. 목록을 손으로 적지 않아, provider를 올려 경로가 늘어도 함께 본다. */
function providerRoutes(): { readonly method: string; readonly path: string }[] {
  const endpoints = Object.values(auth.api) as unknown as readonly { readonly path?: string; readonly options: { readonly method: string | readonly string[] } }[];
  return endpoints.flatMap((endpoint) => endpoint.path === undefined
    ? []
    : [endpoint.options.method].flat().map((method) => ({ method, path: `${AUTH_BASE_PATH}${endpoint.path!.replace(/:\w+/g, "x")}` })));
}

describe("점검 세션 내주기", () => {
  test("토큰이 맞으면 10분짜리 읽기 전용 세션을 쿠키로 내주고 세션 확인이 로그인으로 받아들인다", async () => {
    const response = await requestSession();

    expect(response.status).toBe(204);
    expect(response.headers.get("cache-control")).toBe("private, no-store");
    expect(sessions()).toHaveLength(1);
    const [session] = sessions();
    expect(session).toMatchObject({ userId: PROBE_USER, readOnly: true });
    const lifetime = (session!.expiresAt as Date).getTime() - (session!.createdAt as Date).getTime();
    expect(lifetime).toBeGreaterThan(9 * 60_000);
    expect(lifetime).toBeLessThanOrEqual(10 * 60_000);

    const read = await call("GET", SESSION_READ, cookieOf(response));
    expect(read.status).toBe(200);
    expect(await read.json()).toMatchObject({ user: { id: PROBE_USER } });
  });

  test("토큰이 없거나 틀리면 401이고 계정을 찾지도 세션을 만들지도 않는다", async () => {
    let asked = 0;
    subject = () => { asked += 1; return Promise.resolve(PROBE_USER); };

    for (const presented of [null, "wrong", `${TOKEN}x`]) {
      token = presented;
      const response = await requestSession();
      expect(response.status).toBe(401);
      expect(response.headers.getSetCookie()).toEqual([]);
    }
    expect(asked).toBe(0);
    expect(sessions()).toEqual([]);
  });

  test("토큰을 넣지 않은 배포에는 이 경로가 없다", async () => {
    const response = await requestSession("/disabled");

    expect(response.status).toBe(404);
    expect(sessions()).toEqual([]);
  });

  test("점검 계정이 없거나 로그인 사용자가 지워졌으면 409이고 세션을 만들지 않는다", async () => {
    subject = () => Promise.resolve(null);
    expect((await requestSession()).status).toBe(409);

    subject = () => Promise.resolve("deleted-user");
    const deleted = await requestSession();
    expect(deleted.status).toBe(409);
    expect(deleted.headers.getSetCookie()).toEqual([]);
    expect(sessions()).toEqual([]);
  });

  test("저장소에 닿지 못하면 503으로 닫고 쿠키를 주지 않는다", async () => {
    subject = () => Promise.reject(new Error("connection refused"));

    const response = await requestSession();

    expect(response.status).toBe(503);
    expect(response.headers.getSetCookie()).toEqual([]);
  });

  test("다시 내주면 앞서 내준 세션은 없어진다", async () => {
    const first = withoutCopy(await issuedCookie());
    const second = withoutCopy(await issuedCookie());

    const authenticator = createBetterAuthSessionAuthenticator(auth, systemClock);
    expect(sessions()).toHaveLength(1);
    expect(await authenticator.authenticate(new Headers({ cookie: first }))).toBeNull();
    expect(await authenticator.authenticate(new Headers({ cookie: second }))).toMatchObject({ subject: PROBE_USER, readOnly: true });
  });

  test("로그에는 결과만 남고 토큰과 쿠키는 남지 않는다", async () => {
    const cookie = await issuedCookie();
    token = "wrong-token-value";
    await requestSession();

    const text = lines.join("");
    expect(lines.map((line) => JSON.parse(line) as Row).filter((record) => record.event === "probe_session_requested").map((record) => record.status))
      .toEqual([204, 401]);
    expect(text).not.toContain(TOKEN);
    expect(text).not.toContain("wrong-token-value");
    expect(text).not.toContain(sessions()[0]!.token as string);
    for (const part of cookie.split("; ")) expect(text).not.toContain(part.split("=")[1]!);
  });

  test("세션을 만드는 endpoint는 provider의 HTTP 경로로 열리지 않는다", async () => {
    expect((auth.api.issueReadOnlySession as unknown as { readonly path?: string }).path).toBeUndefined();

    for (const path of ["issueReadOnlySession", "issue-read-only-session", "eatbid-read-only-session/issue-read-only-session"]) {
      const response = await fetch(`${origin}${AUTH_BASE_PATH}/${path}`, {
        method: "POST",
        headers: { "content-type": "application/json", origin: WEB_ORIGIN },
        body: JSON.stringify({ userId: PROBE_USER }),
      });
      expect(response.status).toBe(404);
    }
    expect(sessions()).toEqual([]);
  });
});

describe("읽기 전용 세션이 할 수 있는 일", () => {
  test("provider 전송에서는 세션 확인 GET 하나만 받고 나머지 경로는 모두 403이다", async () => {
    const cookie = await issuedCookie();
    const routes = providerRoutes();
    // 조립이 달라져 목록이 비면 아래 반복이 아무것도 확인하지 않는다.
    expect(routes.length).toBeGreaterThan(20);
    const before = structuredClone(store[authTableNames.session]);

    const allowed: string[] = [];
    for (const { method, path } of routes) {
      const response = await call(method, path, cookie);
      if (response.status !== 403) allowed.push(`${method} ${path}`);
    }

    expect(allowed).toEqual([`GET ${SESSION_READ}`]);
    expect(sessions()).toEqual(before!);
  });

  test("세션 갱신 요청은 거절되고 저장된 만료가 바뀌지 않는다", async () => {
    const cookie = withoutCopy(await issuedCookie());
    const before = (sessions()[0]!.expiresAt as Date).getTime();

    expect((await call("POST", SESSION_READ, cookie)).status).toBe(403);
    expect((sessions()[0]!.expiresAt as Date).getTime()).toBe(before);
  });

  test("세션 확인의 답은 화면에 갱신을 권하지 않는다", async () => {
    const cookie = await issuedCookie();
    const reread = cookie.split("; ").filter((part) => !part.includes("session_data")).join("; ");
    expect(reread).not.toBe(cookie);

    // 권하면 화면이 갱신 POST를 보내고 403을 받아, 점검이 재는 화면에만 실패한 요청이 하나 생긴다.
    for (const sent of [cookie, reread]) {
      const answer = await (await call("GET", SESSION_READ, sent)).json() as { user: { id: string }; needsRefresh?: boolean };
      expect([answer.user.id, answer.needsRefresh ?? false]).toEqual([PROBE_USER, false]);
    }
  });

  test("만든 지 10분이 지나면 저장된 만료가 길어도 로그인으로 보지 않고, 전송도 계속 막는다", async () => {
    const cookie = withoutCopy(await issuedCookie());
    const headers = new Headers({ cookie });
    sessions()[0]!.expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60_000);

    expect(await createBetterAuthSessionAuthenticator(auth, clockAhead(9)).authenticate(headers)).toMatchObject({ readOnly: true });
    expect(await createBetterAuthSessionAuthenticator(auth, clockAhead(11)).authenticate(headers)).toBeNull();

    sessions()[0]!.createdAt = new Date(Date.now() - 11 * 60_000);
    expect(await createBetterAuthSessionAuthenticator(auth, systemClock).authenticate(headers)).toBeNull();
    expect((await call("POST", SESSION_READ, cookie)).status).toBe(403);
  });

  test("읽기 전용 표시는 provider의 어떤 HTTP 응답에도 나오지 않는다", async () => {
    const customer = (await signInThroughAdapter(auth, { email: "customer@example.com" })).headers.get("cookie")!;
    const probe = await issuedCookie();
    const answers: { readonly from: string; readonly text: string }[] = [];
    for (const { method, path } of providerRoutes()) {
      // 로그아웃과 회수는 뒤의 요청이 쓸 세션을 없앤다. 세션을 돌려주지 않는 경로다.
      if (/sign-out|revoke|delete-user/.test(path)) continue;
      answers.push({ from: `${method} ${path}`, text: await (await call(method, path, customer)).text() });
    }
    answers.push({ from: "점검 세션", text: await (await call("GET", SESSION_READ, probe)).text() });

    // 세션을 돌려준 응답이 하나도 없으면 아래 확인은 아무것도 보지 않은 것이다.
    expect(answers.filter(({ text }) => text.includes("expiresAt")).map(({ from }) => from))
      .toEqual(expect.arrayContaining([`GET ${SESSION_READ}`, `POST ${SESSION_READ}`, `GET ${AUTH_BASE_PATH}/list-sessions`, "점검 세션"]));
    expect(answers.filter(({ text }) => text.includes("readOnly")).map(({ from }) => from)).toEqual([]);
    // 서버 코드는 같은 세션에서 표시를 읽는다.
    expect(await createBetterAuthSessionAuthenticator(auth, systemClock).authenticate(new Headers({ cookie: probe }))).toMatchObject({ readOnly: true });
  });

  test("세션을 확인하지 못하면 503이고, Google에서 돌아온 요청은 로그인 화면으로 보내고 실패로 센다", async () => {
    const cookie = withoutCopy((await signInThroughAdapter(auth, { email: "customer@example.com" })).headers.get("cookie")!);
    const stored = sessions();
    // 표를 없애 저장소 조회가 실패하게 한다.
    delete store[authTableNames.session];
    try {
      expect((await call("POST", `${AUTH_BASE_PATH}/sign-out`, cookie)).status).toBe(503);
      expect(lines.join("")).not.toContain("sign_in_failed");

      const returned = await call("GET", `${AUTH_BASE_PATH}/callback/google?code=code&state=state`, cookie);
      expect([returned.status, returned.headers.get("location")]).toEqual([302, "/login?error=internal_server_error"]);
      expect(lines.filter((line) => line.includes("sign_in_failed"))).toHaveLength(1);
    } finally {
      store[authTableNames.session] = stored;
    }
  });

  test("고객 세션과 로그인 시작은 달라지지 않는다", async () => {
    const customer = await signInThroughAdapter(auth, { email: "customer@example.com" });
    const cookie = customer.headers.get("cookie")!;

    expect(await createBetterAuthSessionAuthenticator(auth, clockAhead(60)).authenticate(customer.headers))
      .toMatchObject({ subject: customer.userId, readOnly: false });
    expect((await call("POST", SESSION_READ, cookie)).status).toBe(200);
    expect((await call("POST", `${AUTH_BASE_PATH}/sign-out`, cookie)).status).toBe(200);
    const signIn = await fetch(`${origin}${AUTH_BASE_PATH}/sign-in/social`, {
      method: "POST",
      headers: { "content-type": "application/json", origin: WEB_ORIGIN },
      body: JSON.stringify({ provider: "google", callbackURL: "/home" }),
    });
    expect(signIn.status).toBe(200);
  });
});
