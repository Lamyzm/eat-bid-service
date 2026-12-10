import { describe, expect, test } from "bun:test";
import {
  classifyPostgresFailure,
  findPostgresError,
  isTransientDatabaseFailure,
  KNOWN_CONSTRAINTS,
  violatedKnownExclusion,
} from "./postgres-failure";

const wrapped = (inner: object) => Object.assign(new Error("Failed query"), { cause: Object.assign(new Error("inner"), inner) });

describe("PostgreSQL 오류 분류", () => {
  test("원인 사슬 다섯 단 안에서 SQLSTATE와 postgres.js 제약 이름을 찾는다", () => {
    expect(findPostgresError(wrapped({ code: "23505", constraint_name: "x_key" }))).toEqual({ sqlState: "23505", constraint: "x_key" });
    expect(findPostgresError({ code: "23505", constraint: "y_key" })).toEqual({ sqlState: "23505", constraint: "y_key" });
    const deep = { cause: { cause: { cause: { cause: { cause: { code: "23505" } } } } } };
    expect(findPostgresError(deep)).toBeNull();
    const cyclic: { cause?: unknown } = {};
    cyclic.cause = cyclic;
    expect(findPostgresError(cyclic)).toBeNull();
  });

  test("아는 제약의 위반만 이름과 함께 분류하고 모르는 제약은 결함으로 둔다", () => {
    expect(classifyPostgresFailure(wrapped({ code: "23505", constraint_name: KNOWN_CONSTRAINTS.identitySubject })))
      .toEqual({ kind: "unique-violation", constraint: KNOWN_CONSTRAINTS.identitySubject });
    expect(classifyPostgresFailure(wrapped({ code: "23505", constraint_name: "someone_else_key" })))
      .toEqual({ kind: "defect", sqlState: "23505", constraint: "someone_else_key" });
    expect(violatedKnownExclusion(wrapped({ code: "23P01", constraint_name: KNOWN_CONSTRAINTS.marketSeatNoOverlap })))
      .toBe(KNOWN_CONSTRAINTS.marketSeatNoOverlap);
    expect(violatedKnownExclusion(wrapped({ code: "23P01", constraint_name: "other_exclusion" }))).toBeNull();
  });

  test("시간 초과·연결 한도·종료 중·연결 예외는 사용 불가로 분류한다", () => {
    for (const code of ["57014", "53300", "57P01", "57P03", "08006"]) {
      expect(classifyPostgresFailure(wrapped({ code }))).toEqual({ kind: "unavailable", reason: code });
    }
  });

  test("SQLSTATE 없는 postgres.js 연결 실패도 code로 알아봐 사용 불가로 분류한다", () => {
    // postgres.js는 연결 실패를 `write CONNECT_TIMEOUT host:port` 문구와 code로 낸다. 풀이 차서 끊기는 오류는 없다.
    const connectTimeout = Object.assign(new Error("write CONNECT_TIMEOUT db:5432"), { code: "CONNECT_TIMEOUT", errno: "CONNECT_TIMEOUT" });
    expect(isTransientDatabaseFailure(Object.assign(new Error("Failed query"), { cause: connectTimeout }))).toBe(true);
    expect(isTransientDatabaseFailure(Object.assign(new Error("ended"), { code: "CONNECTION_ENDED" }))).toBe(true);
    expect(isTransientDatabaseFailure(Object.assign(new Error("refused"), { code: "ECONNREFUSED" }))).toBe(true);
  });

  test("다섯 글자 소켓 code EPIPE를 SQLSTATE로 잘못 읽지 않고 사용 불가로 본다", () => {
    expect(classifyPostgresFailure({ cause: { code: "EPIPE" } })).toEqual({ kind: "unavailable", reason: "EPIPE" });
  });

  test("잠금 대기 초과·교착은 다시 하면 될 수 있는 실패로 보고 값 길이 초과는 아니다", () => {
    expect(isTransientDatabaseFailure({ code: "55P03" })).toBe(true);
    expect(isTransientDatabaseFailure({ code: "25P03" })).toBe(true);
    expect(isTransientDatabaseFailure({ code: "40P01" })).toBe(true);
    expect(isTransientDatabaseFailure({ code: "22001" })).toBe(false);
    expect(isTransientDatabaseFailure({ code: "23505", constraint_name: "unknown_key" })).toBe(false);
  });

  test("재시도 가능한 충돌과 값 길이 초과를 따로 분류하고, PostgreSQL 오류가 아니면 null이다", () => {
    expect(classifyPostgresFailure({ code: "40P01" })).toEqual({ kind: "conflict", reason: "40P01" });
    expect(classifyPostgresFailure({ code: "55P03" })).toEqual({ kind: "conflict", reason: "55P03" });
    expect(classifyPostgresFailure({ code: "22001" })).toEqual({ kind: "invalid-value", reason: "22001" });
    expect(classifyPostgresFailure(new TypeError("bad"))).toBeNull();
    expect(classifyPostgresFailure(Object.assign(new Error("x"), { code: "EACCES" }))).toBeNull();
    expect(classifyPostgresFailure("57014")).toBeNull();
  });
});

describe("postgres.js 실제 연결 실패의 꼴", () => {
  // driver 판이 연결 실패 code를 바꾸면 분류가 조용히 500으로 돌아간다. 문서 대신 실제 driver로 고정한다.
  test("응답하지 않는 서버는 CONNECT_TIMEOUT, 닫힌 풀은 CONNECTION_ENDED로 끝나고 둘 다 사용 불가다", async () => {
    const { createServer } = await import("node:net");
    const { default: postgres } = await import("postgres");
    const silent = createServer(() => undefined);
    await new Promise<void>((resolve) => silent.listen(0, "127.0.0.1", resolve));
    const address = silent.address();
    if (address === null || typeof address === "string") throw new TypeError("listen address missing");
    const client = postgres(`postgres://u:p@127.0.0.1:${address.port}/db`, { connect_timeout: 1, max: 1 });
    try {
      const timedOut = await client`select 1`.then(() => null, (error: unknown) => error);
      expect((timedOut as { code?: unknown }).code).toBe("CONNECT_TIMEOUT");
      expect(isTransientDatabaseFailure(timedOut)).toBe(true);
    } finally {
      await client.end({ timeout: 0 });
      silent.close();
    }
    const ended = await client`select 1`.then(() => null, (error: unknown) => error);
    expect((ended as { code?: unknown }).code).toBe("CONNECTION_ENDED");
    expect(isTransientDatabaseFailure(ended)).toBe(true);
  }, 10_000);
});
