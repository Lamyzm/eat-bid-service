import { afterEach, beforeEach, expect, test } from "bun:test";
import { memoryAdapter } from "better-auth/adapters/memory";
import express from "express";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import { systemClock } from "@eatbid/domain";
import { parseEnvironment } from "../config/environment";
import { LoggingModule } from "../logging/logging.module";
import { createAuthInstance } from "./auth-instance";
import { createAuthTransportMount } from "./auth-transport";

const WEB_ORIGIN = "http://localhost:3000";
const TOKEN_ENDPOINT = "https://oauth2.googleapis.com/token";
const systemFetch = globalThis.fetch;

/** 가짜 Google 토큰 서버다. 시험마다 연결 실패와 정상 응답을 바꾼다. */
let tokenEndpoint: () => Promise<Response>;
let server: Server;
let origin: string;
let logLines: string[];

const connectTimeout = async (): Promise<Response> => {
  throw new TypeError("fetch failed", {
    cause: Object.assign(new AggregateError([]), { code: "ETIMEDOUT" }),
  });
};

const issuesToken = async (): Promise<Response> => {
  const part = (value: object) => Buffer.from(JSON.stringify(value)).toString("base64url");
  const claims = { sub: "google-subject", email: "buyer@example.test", email_verified: true, name: "시험 사용자" };
  return Response.json({
    access_token: "access",
    token_type: "Bearer",
    id_token: `${part({ alg: "RS256", kid: "test" })}.${part(claims)}.signature`,
  });
};

beforeEach(async () => {
  logLines = [];
  const environment = parseEnvironment({
    NODE_ENV: "test",
    DATABASE_URL: "postgres://eatbid_api:unused@127.0.0.1:1/unused",
    BETTER_AUTH_SECRET: "t".repeat(48),
    BETTER_AUTH_URL: WEB_ORIGIN,
    GOOGLE_CLIENT_ID: "client-id",
    GOOGLE_CLIENT_SECRET: "client-secret",
  });
  const logger = LoggingModule.create(environment, systemClock, (line) => logLines.push(line));
  const auth = createAuthInstance({
    environment: environment.auth!,
    database: {
      adapter: memoryAdapter({ user: [], session: [], account: [], verification: [], rateLimit: [] }),
      schemaOptions: {},
    },
    trustedOrigins: [WEB_ORIGIN],
    logger,
  });
  const application = express();
  createAuthTransportMount(auth, logger)(application);
  server = await new Promise<Server>((resolve) => {
    const listening = application.listen(0, "127.0.0.1", () => resolve(listening));
  });
  origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  globalThis.fetch = Object.assign(
    (input: string | URL | Request, init?: RequestInit) =>
      String(input) === TOKEN_ENDPOINT ? tokenEndpoint() : systemFetch(input, init),
    { preconnect: systemFetch.preconnect },
  );
});

afterEach(async () => {
  globalThis.fetch = systemFetch;
  await new Promise((resolve) => server.close(resolve));
});

/** 로그인 단추를 누른 브라우저다. Google 화면에서 돌아올 때 실어 올 state와 쿠키를 돌려준다. */
async function startSignIn(callbackURL = "/auctions/5796468"): Promise<{ readonly state: string; readonly cookie: string }> {
  const response = await systemFetch(`${origin}/api/auth/sign-in/social`, {
    method: "POST",
    headers: { "content-type": "application/json", origin: WEB_ORIGIN },
    body: JSON.stringify({
      provider: "google",
      callbackURL,
      errorCallbackURL: "/login?next=%2Fauctions%2F5796468",
    }),
  });
  expect(response.status).toBe(200);
  const { url } = await response.json() as { readonly url: string };
  return {
    state: new URL(url).searchParams.get("state")!,
    cookie: response.headers.getSetCookie().map((line) => line.split(";")[0]).join("; "),
  };
}

async function returnFromGoogle(query: Record<string, string>, cookie = ""): Promise<string | null> {
  const response = await systemFetch(`${origin}/api/auth/callback/google?${new URLSearchParams(query)}`, {
    headers: { cookie },
    redirect: "manual",
  });
  return response.headers.get("location");
}

function recordedFailures(): unknown[] {
  return logLines
    .map((line) => JSON.parse(line) as { readonly event: string; readonly reason?: string })
    .filter((record) => record.event === "sign_in_failed")
    .map((record) => record.reason);
}

test("Google에 끝내 연결하지 못하면 보던 화면을 지닌 로그인 화면으로 돌아오고, 다시 누르면 로그인된다", async () => {
  tokenEndpoint = connectTimeout;
  const failed = await startSignIn();

  expect(await returnFromGoogle({ code: "one-time-code", state: failed.state }, failed.cookie))
    .toBe("/login?next=%2Fauctions%2F5796468&error=invalid_code");
  expect(recordedFailures()).toEqual(["token_exchange"]);
  expect(logLines.join("")).not.toContain("one-time-code");

  tokenEndpoint = issuesToken;
  const retried = await startSignIn();

  expect(await returnFromGoogle({ code: "second-code", state: retried.state }, retried.cookie))
    .toBe("/auctions/5796468");
  expect(recordedFailures()).toEqual(["token_exchange"]);
});

test("받은 토큰을 읽지 못해 서버 오류가 나도 빈 화면 대신 로그인 화면으로 보낸다", async () => {
  tokenEndpoint = async () => Response.json({ access_token: "access", token_type: "Bearer", id_token: "broken" });
  const { state, cookie } = await startSignIn();

  expect(await returnFromGoogle({ code: "one-time-code", state }, cookie)).toBe("/login?error=internal_server_error");
  expect(recordedFailures()).toEqual(["other"]);
});

test("로그인한 뒤 돌아가는 화면의 주소에 error가 있어도 실패로 세지 않는다", async () => {
  tokenEndpoint = issuesToken;
  const { state, cookie } = await startSignIn("/today?error=x");

  expect(await returnFromGoogle({ code: "one-time-code", state }, cookie)).toBe("/today?error=x");
  expect(recordedFailures()).toEqual([]);
});

test("Google 화면에서 취소하면 실패가 아니라 취소로 기록한다", async () => {
  const { state, cookie } = await startSignIn();

  expect(await returnFromGoogle({ error: "access_denied", state }, cookie))
    .toBe("/login?next=%2Fauctions%2F5796468&error=access_denied");
  expect(recordedFailures()).toEqual(["cancelled"]);
});

test("돌아갈 주소를 모르는 실패도 랜딩이 아니라 로그인 화면으로 보낸다", async () => {
  expect(await returnFromGoogle({ code: "one-time-code" })).toBe("/login?error=state_not_found");
  expect(recordedFailures()).toEqual(["state"]);
});
