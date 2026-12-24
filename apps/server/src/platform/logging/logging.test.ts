import { describe, expect, test } from "bun:test";
import { fixedClock, milliseconds, Temporal } from "@eatbid/domain";

const clock = fixedClock(Temporal.Instant.from("2026-08-30T09:00:00.123456789Z"));

describe("운영 logging", () => {
  test("완료 record에는 route template과 비민감 allowlist만 남긴다", async () => {
    const module = await import("./logging.module").catch(() => undefined);
    expect(module, "logging boundary must exist").toBeDefined();
    // records는 RedactingJsonLogger에 없다. 관측이 필요한 이 assertion만 test 전용 RecordingJsonLogger로 만든다(EAT-157).
    const logger = new module!.RecordingJsonLogger({
      buildSha: "a".repeat(40),
      clock,
      write: () => undefined,
    });
    logger.completion({
      requestId: "req-1",
      method: "GET",
      route: "/api/v1/things/:thingId",
      status: 200,
      duration: milliseconds(12),
    });
    expect(logger.records.at(-1)).toMatchObject({
      timestamp: "2026-08-30T09:00:00.123456789Z",
      service: "eatbid-server",
      requestId: "req-1",
      route: "/api/v1/things/:thingId",
      status: 200,
      durationMs: 12,
    });
    expect(JSON.stringify(logger.records)).not.toContain("?token=");
  });

  test("완료 record는 요청이 보낸 SQL 문장 수를 싣고, 모르면 필드를 비운다(ADR 0125)", async () => {
    const { RecordingJsonLogger } = await import("./logging.module");
    const logger = new RecordingJsonLogger({ buildSha: "b".repeat(40), clock, write: () => undefined });
    logger.completion({ requestId: "req-2", method: "GET", route: "/api/v1/things", status: 200, duration: milliseconds(3), sqlStatements: 4 });
    expect(logger.records.at(-1)).toMatchObject({ requestId: "req-2", sqlStatements: 4 });
    logger.completion({ requestId: "req-3", method: "GET", route: "/api/v1/things", status: 200, duration: milliseconds(3) });
    expect(logger.records.at(-1)).not.toHaveProperty("sqlStatements");
  });

  test("부수 기록 실패는 경고 한 줄로 남기고 오류 원문을 싣지 않는다", async () => {
    const { RecordingJsonLogger } = await import("./logging.module");
    const logger = new RecordingJsonLogger({ buildSha: "c".repeat(40), clock, write: () => undefined });
    logger.sideEffectFailure("bid_display_record_failed", new Error("password=secret token=abc"));
    expect(logger.records.at(-1)).toMatchObject({ level: "warn", event: "bid_display_record_failed", errorName: "Error" });
    expect(JSON.stringify(logger.records)).not.toContain("secret");
  });

  test("값 재료 읽기 실패는 재료·회복 여부·DB 오류 코드만 남기고 문장과 업체를 싣지 않는다", async () => {
    const { RecordingJsonLogger } = await import("./logging.module");
    const logger = new RecordingJsonLogger({ buildSha: "d".repeat(40), clock, write: () => undefined });
    const driver = Object.assign(new Error("canceling statement for supplier 8004 amount 8915400"), { code: "57014" });
    logger.valueReadFailure({ source: "selection", outcome: "failed", error: new Error("wrapped 8004", { cause: driver }) });
    expect(logger.records.at(-1)).toMatchObject({
      level: "warn", event: "value_read_failed", source: "selection", outcome: "failed", cause: { errorCode: "57014" },
    });
    expect(JSON.stringify(logger.records)).not.toContain("8004");
    expect(JSON.stringify(logger.records)).not.toContain("8915400");
  });

  test("민감 error fixture를 직렬화 log에 넣지 않는다", async () => {
    const { RedactingJsonLogger, writeSafeFailure } = await import("./logging.module");
    const lines: string[] = [];
    const logger = new RedactingJsonLogger({
      buildSha: "b".repeat(40),
      clock,
      write: (line) => lines.push(line),
    });
    const secrets = [
      "Basic YWRtaW46YmFzaWMtc2VjcmV0",
      "Bearer bearer.secret+complete/token==",
      "Cookie: session=cookie-secret; preference=second-cookie-secret",
      "/path?raw=query-secret",
      'requestBody={"password":"body-secret"}',
      'responseBody={"token":"response-secret"}',
      'requestBody: {"password":"colon-body-secret"}',
      "person@example.com",
      "shareToken=share-supersecret",
      "shareToken: colon-share-supersecret",
      "123-45-67890",
      "multiline-secret-first\nmultiline-secret-second",
    ];
    const nested = new Error(secrets.at(-1), { cause: { payload: secrets.join("\n") } });
    const error = new TypeError(secrets.join("\n"), { cause: nested });
    Object.assign(error, { code: "EADDRINUSE", name: "Bearer hidden-in-name" });
    Object.assign(nested, { code: "shareToken: hidden-in-code" });
    error.stack = `TypeError: ${secrets.join("\n")}\n    at ${secrets[3]}:1:1`;
    logger.defect({ requestId: "req-2", route: "/api/v1/fail", error });
    logger.error(secrets.join("\n"), "UnsafeContext");
    writeSafeFailure("bootstrap_failed", error, clock, (line) => lines.push(line));
    const serialized = lines.join("\n");
    for (const secret of secrets) expect(serialized).not.toContain(secret);
    for (const secretFragment of [
      "YWRtaW46YmFzaWMtc2VjcmV0",
      "bearer.secret+complete/token==",
      "cookie-secret",
      "second-cookie-secret",
      "colon-body-secret",
      "colon-share-supersecret",
      "multiline-secret-first",
      "multiline-secret-second",
      "hidden-in-name",
      "hidden-in-code",
    ]) expect(serialized).not.toContain(secretFragment);
    expect(serialized).toContain("req-2");
    expect(serialized).toContain('"errorName":"TypeError"');
    expect(serialized).toContain('"errorCode":"EADDRINUSE"');
    expect(serialized).toContain('"causeClassification":"error"');
    expect(serialized).toContain('"causeClassification":"non_error"');
    for (const line of lines) expect(() => JSON.parse(line)).not.toThrow();
  });

  test("악의적 error accessor도 안전한 fallback logging을 깨뜨리지 못한다", async () => {
    const { writeSafeFailure } = await import("./logging.module");
    const hostile = new Error("raw-secret");
    Object.defineProperties(hostile, {
      stack: { configurable: true, get: () => ({ payload: "stack-secret" }) },
      code: { configurable: true, get: () => { throw new Error("code-secret"); } },
      cause: { configurable: true, get: () => { throw new Error("cause-secret"); } },
    });
    const lines: string[] = [];
    expect(() => writeSafeFailure(
      "bootstrap_failed",
      hostile,
      clock,
      (line) => lines.push(line),
    )).not.toThrow();
    expect(lines).toHaveLength(1);
    expect(JSON.parse(lines[0]!).timestamp).toBe("2026-08-30T09:00:00.123456789Z");
    expect(lines[0]).not.toContain("secret");
    expect(() => JSON.parse(lines[0]!)).not.toThrow();
  });
});
