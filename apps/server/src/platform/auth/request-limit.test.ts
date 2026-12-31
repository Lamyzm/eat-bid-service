import { afterAll, beforeAll, beforeEach, describe, expect, test } from "bun:test";
import { memoryAdapter } from "better-auth/adapters/memory";
import express from "express";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import { systemClock } from "@eatbid/domain";
import { parseEnvironment } from "../config/environment";
import { LoggingModule } from "../logging/logging.module";
import { createAuthInstance } from "./auth-instance";
import { createAuthTransportMount } from "./auth-transport";
import { createBetterAuthSessionAuthenticator } from "./better-auth-session-authenticator";

const WEB_ORIGIN = "http://localhost:3000";
const ALLOWED = 200;
const LIMITED = 429;

const counted: Record<string, unknown[]> = { user: [], session: [], account: [], verification: [], rateLimit: [] };
let server: Server;
let origin: string;
let auth: ReturnType<typeof createAuthInstance>;

beforeAll(async () => {
  const environment = parseEnvironment({
    NODE_ENV: "test",
    DATABASE_URL: "postgres://eatbid_api:unused@127.0.0.1:1/unused",
    BETTER_AUTH_SECRET: "t".repeat(48),
    BETTER_AUTH_URL: WEB_ORIGIN,
    GOOGLE_CLIENT_ID: "client-id",
    GOOGLE_CLIENT_SECRET: "client-secret",
  });
  const logger = LoggingModule.create(environment, systemClock, () => undefined);
  auth = createAuthInstance({
    environment: environment.auth!,
    database: { adapter: memoryAdapter(counted), schemaOptions: {} },
    trustedOrigins: [WEB_ORIGIN],
    logger,
  });
  const application = express();
  createAuthTransportMount(auth, logger)(application);
  server = await new Promise<Server>((resolve) => {
    const listening = application.listen(0, "127.0.0.1", () => resolve(listening));
  });
  origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});

afterAll(() => new Promise((resolve) => server.close(resolve)));

beforeEach(() => {
  counted.rateLimit!.length = 0;
});

async function startSignIn(address: Record<string, string>): Promise<number> {
  const response = await fetch(`${origin}/api/auth/sign-in/social`, {
    method: "POST",
    headers: { "content-type": "application/json", origin: WEB_ORIGIN, ...address },
    body: JSON.stringify({ provider: "google", callbackURL: "/home" }),
  });
  return response.status;
}

async function repeat(times: number, request: () => Promise<number>): Promise<number[]> {
  const statuses: number[] = [];
  for (let index = 0; index < times; index += 1) statuses.push(await request());
  return statuses;
}

describe("접속 주소별 로그인 요청 제한", () => {
  test("같은 주소는 로그인 시작을 10번까지 받고 그다음은 429로 답한다", async () => {
    const office = { "cf-connecting-ip": "203.0.113.10" };

    expect(await repeat(11, () => startSignIn(office))).toEqual([...Array<number>(10).fill(ALLOWED), LIMITED]);
  });

  test("한 주소가 한도에 닿아도 다른 주소는 로그인을 시작한다", async () => {
    await repeat(10, () => startSignIn({ "cf-connecting-ip": "203.0.113.10" }));

    expect(await startSignIn({ "cf-connecting-ip": "203.0.113.10" })).toBe(LIMITED);
    expect(await startSignIn({ "cf-connecting-ip": "203.0.113.11" })).toBe(ALLOWED);
  });

  test("앞단의 헤더가 없으면 다른 주소 헤더를 보지 않고 모두 하나로 센다", async () => {
    let last = 0;
    const statuses = await repeat(11, () => startSignIn({ "x-forwarded-for": `203.0.113.${last += 1}` }));

    expect(statuses).toEqual([...Array<number>(10).fill(ALLOWED), LIMITED]);
  });

  test("세션 확인은 한 주소에서 한꺼번에 60번 불러도 받는다", async () => {
    const ask = async () => (await fetch(`${origin}/api/auth/get-session`, {
      headers: { "cf-connecting-ip": "203.0.113.10" },
    })).status;

    expect(new Set(await Promise.all(Array.from({ length: 60 }, ask)))).toEqual(new Set([ALLOWED]));
  });

  test("서버가 요청마다 하는 세션 검증은 횟수에 들어가지 않는다", async () => {
    const authenticator = createBetterAuthSessionAuthenticator(auth, systemClock);
    for (let index = 0; index < 200; index += 1) expect(await authenticator.authenticate(new Headers())).toBeNull();

    expect(counted.rateLimit).toEqual([]);
  });
});
