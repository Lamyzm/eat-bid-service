import { EventEmitter } from "node:events";

import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  HttpException,
  NotFoundException,
  ServiceUnavailableException,
  UnauthorizedException,
  type ArgumentsHost,
} from "@nestjs/common";
import { describe, expect, test } from "bun:test";
// records는 RedactingJsonLogger에 없다. 이 파일의 두 테스트 모두 logger.records를 읽으므로
// 관측 전용 RecordingJsonLogger로 만든다(EAT-157).
import { RecordingJsonLogger } from "../logging/logging.module";
import { fixedClock, Temporal } from "@eatbid/domain";
import { disconnectSignalOf } from "./disconnect-signal";
import { ProblemDetailsFilter } from "./problem-details.filter";
import { claimCompletionLog } from "./request-completion-log";
import { ResponseSchemaViolation } from "./response-schema.interceptor";
import { InvalidFieldsException } from "./standard-schema.pipe";

/** filter가 읽고 지우는 응답 머리다. 이름은 Node처럼 대소문자를 가리지 않는다. */
function responseHeaders(initial: Readonly<Record<string, string>> = {}) {
  const headers = new Map(Object.entries(initial));
  return {
    headers,
    hasHeader: (name: string) => headers.has(name.toLowerCase()),
    setHeader: (name: string, value: string) => { headers.set(name.toLowerCase(), value); },
    removeHeader: (name: string) => { headers.delete(name.toLowerCase()); },
  };
}

describe("Problem Details 상태 매핑", () => {
  test("예외 detail을 반사하지 않고 전체 운영 status taxonomy로 매핑한다", async () => {
    const module = await import("./problem-details.filter").catch(() => undefined);
    expect(module, "Problem Details filter must exist").toBeDefined();
    const expected = new Map([
      [400, "VALIDATION_ERROR"], [401, "UNAUTHENTICATED"], [403, "FORBIDDEN"],
      [404, "NOT_FOUND"], [409, "CONFLICT"], [429, "RATE_LIMITED"],
      [503, "DEPENDENCY_UNAVAILABLE"], [500, "INTERNAL_ERROR"],
    ]);
    for (const [status, code] of expected) {
      expect(module!.problemForStatus(status, "req-taxonomy")).toEqual(expect.objectContaining({
        status,
        code,
        requestId: "req-taxonomy",
      }));
    }
  });

  test("exception filter가 모든 status family에 application/problem+json을 내보낸다", () => {
    const logger = new RecordingJsonLogger({
      buildSha: "a".repeat(40),
      clock: fixedClock(Temporal.Instant.from("2026-08-30T09:00:00Z")),
      write: () => undefined,
    });
    const filter = new ProblemDetailsFilter(logger);
    const cases: ReadonlyArray<readonly [unknown, number, string]> = [
      [new BadRequestException(), 400, "VALIDATION_ERROR"],
      [new UnauthorizedException(), 401, "UNAUTHENTICATED"],
      [new ForbiddenException(), 403, "FORBIDDEN"],
      [new NotFoundException(), 404, "NOT_FOUND"],
      [new ConflictException(), 409, "CONFLICT"],
      [new HttpException("limited", 429), 429, "RATE_LIMITED"],
      [new ServiceUnavailableException(), 503, "DEPENDENCY_UNAVAILABLE"],
      [new Error("unexpected person@example.com"), 500, "INTERNAL_ERROR"],
    ];
    for (const [exception, expectedStatus, expectedCode] of cases) {
      const observed: { status?: number; type?: string; body?: unknown } = {};
      const response = {
        ...responseHeaders(),
        locals: {} as Record<string, unknown>,
        status(value: number) { observed.status = value; return this; },
        type(value: string) { observed.type = value; return this; },
        send(value: unknown) { observed.body = value; return this; },
      };
      const host = {
        switchToHttp: () => ({
          getRequest: () => ({ method: "GET", baseUrl: "", route: { path: "/api/v1/test" } }),
          getResponse: () => response,
        }),
      } as unknown as ArgumentsHost;
      filter.catch(exception, host);
      expect(observed.status).toBe(expectedStatus);
      expect(observed.type).toBe("application/problem+json");
      expect(observed.body).toEqual(expect.objectContaining({ status: expectedStatus, code: expectedCode }));
    }
    expect(JSON.stringify(logger.records)).not.toContain("person@example.com");
  });

  test("칸 이름을 싣기로 한 400만 invalidFields를 내보내고, 다른 예외 본문과 로그에는 남기지 않는다", () => {
    const logger = new RecordingJsonLogger({
      buildSha: "a".repeat(40),
      clock: fixedClock(Temporal.Instant.from("2026-08-30T09:00:00Z")),
      write: () => undefined,
    });
    const filter = new ProblemDetailsFilter(logger);
    const send = (exception: unknown): unknown => {
      let body: unknown;
      const response = {
        ...responseHeaders(),
        locals: {} as Record<string, unknown>,
        status() { return this; },
        type() { return this; },
        send(value: unknown) { body = value; return this; },
      };
      filter.catch(exception, {
        switchToHttp: () => ({
          getRequest: () => ({ method: "POST", baseUrl: "", route: { path: "/api/v1/test" } }),
          getResponse: () => response,
        }),
      } as unknown as ArgumentsHost);
      return body;
    };
    expect(send(new InvalidFieldsException(["phoneNumber"]))).toMatchObject({ status: 400, code: "VALIDATION_ERROR", invalidFields: ["phoneNumber"] });
    expect(send(new BadRequestException({ code: "VALIDATION_ERROR", invalidFields: ["누가 넣은 값"] }))).not.toHaveProperty("invalidFields");
    expect(JSON.stringify(logger.records)).not.toContain("phoneNumber");
  });

  test("handler가 붙인 ETag와 재검증 정책을 실패 응답에 남기지 않고, 캐시 정책이 없던 응답에는 새로 붙이지 않는다", () => {
    const logger = new RecordingJsonLogger({
      buildSha: "d".repeat(40),
      clock: fixedClock(Temporal.Instant.from("2026-12-24T09:00:00Z")),
      write: () => undefined,
    });
    const filter = new ProblemDetailsFilter(logger);
    const headersAfter = (initial: Readonly<Record<string, string>>) => {
      const response = {
        ...responseHeaders(initial),
        locals: {} as Record<string, unknown>,
        status() { return this; },
        type() { return this; },
        send() { return this; },
      };
      filter.catch(new ResponseSchemaViolation(), {
        switchToHttp: () => ({ getRequest: () => ({ method: "GET", baseUrl: "", route: { path: "/api/v1/test" } }), getResponse: () => response }),
      } as unknown as ArgumentsHost);
      return Object.fromEntries(response.headers);
    };
    expect(headersAfter({ "cache-control": "private, no-cache", etag: 'W/"facts"', vary: "Cookie" })).toEqual({
      "cache-control": "private, no-store", vary: "Cookie",
    });
    expect(headersAfter({})).toEqual({});
  });

  test("응답 머리가 이미 나갔으면 기록하고 소켓을 끊을 뿐 본문을 다시 쓰지 않는다", () => {
    const logger = new RecordingJsonLogger({
      buildSha: "b".repeat(40),
      clock: fixedClock(Temporal.Instant.from("2026-12-10T09:00:00Z")),
      write: () => undefined,
    });
    const filter = new ProblemDetailsFilter(logger);
    let written = false;
    let destroyed = false;
    const response = {
      headersSent: true,
      locals: {} as Record<string, unknown>,
      status() { written = true; return this; },
      type() { written = true; return this; },
      send() { written = true; return this; },
    };
    const host = {
      switchToHttp: () => ({
        getRequest: () => ({ method: "GET", baseUrl: "", route: { path: "/api/v1/test" }, socket: { destroy() { destroyed = true; } } }),
        getResponse: () => response,
      }),
    } as unknown as ArgumentsHost;
    filter.catch(new Error("stream broke"), host);
    expect(written).toBe(false);
    expect(destroyed).toBe(true);
    expect(logger.records.some((record) => record.event === "request_defect")).toBe(true);
  });

  test("손님이 끊어 멈춘 계산만 조용히 넘기고, 끊긴 뒤에 난 실제 오류와 연결이 살아 있는 요청의 중단은 그대로 결함으로 남긴다", () => {
    const aborted = () => Object.assign(new Error("The operation was aborted"), { name: "AbortError" });
    const handled = (exception: unknown, request: { readonly signalled: boolean; readonly left: boolean }) => {
      const logger = new RecordingJsonLogger({
        buildSha: "e".repeat(40),
        clock: fixedClock(Temporal.Instant.from("2027-01-01T09:00:00Z")),
        write: () => undefined,
      });
      const sent: number[] = [];
      const response = Object.assign(new EventEmitter(), {
        ...responseHeaders(),
        destroyed: false,
        writableFinished: false,
        locals: {} as Record<string, unknown>,
        status(value: number) { sent.push(value); return this; },
        type() { return this; },
        send() { return this; },
      });
      claimCompletionLog(response as never);
      if (request.signalled) disconnectSignalOf(response as never);
      if (request.left) {
        response.destroyed = true;
        response.emit("close");
      }
      new ProblemDetailsFilter(logger).catch(exception, {
        switchToHttp: () => ({ getRequest: () => ({ method: "GET", baseUrl: "", route: { path: "/api/v1/test" } }), getResponse: () => response }),
      } as unknown as ArgumentsHost);
      return { sent, events: logger.records.map((record) => record.event) };
    };

    expect(handled(aborted(), { signalled: true, left: true })).toEqual({ sent: [], events: [] });
    // 실행이 끝난 뒤 응답을 만들다 난 오류다. 답을 받을 사람이 없어도 원인은 로그에 남아야 한다.
    expect(handled(new TypeError("응답을 만들다 난 결함"), { signalled: true, left: true }).events).toEqual(["request_defect"]);
    expect(handled(new ServiceUnavailableException(undefined, { cause: new Error("DB") }), { signalled: true, left: true }).events).toEqual(["request_dependency_unavailable"]);
    // 우리가 신호를 끊지 않은 중단은 까닭을 모르는 결함이다.
    expect(handled(aborted(), { signalled: true, left: false })).toEqual({ sent: [500], events: ["request_defect"] });
    expect(handled(aborted(), { signalled: false, left: true }).events).toEqual(["request_defect"]);
  });

  test("완료 interceptor에 닿지 못한 거부만 요약 로그로 남기고 예외 message와 원문 URL은 싣지 않는다", () => {
    const logger = new RecordingJsonLogger({
      buildSha: "c".repeat(40),
      clock: fixedClock(Temporal.Instant.from("2026-09-10T09:00:00Z")),
      write: () => undefined,
    });
    const filter = new ProblemDetailsFilter(logger);
    const respond = (exception: unknown, claimed: boolean, route?: string): void => {
      const response = {
        ...responseHeaders(),
        locals: {} as Record<string, unknown>,
        status() { return this; },
        type() { return this; },
        send() { return this; },
      };
      if (claimed) claimCompletionLog(response as never);
      const request = { method: "GET", baseUrl: "", ...(route ? { route: { path: route } } : {}) };
      filter.catch(exception, {
        switchToHttp: () => ({ getRequest: () => request, getResponse: () => response }),
      } as unknown as ArgumentsHost);
    };

    respond(new UnauthorizedException(), false, "/api/v1/auctions/:auctionId");
    respond(new NotFoundException("Cannot GET /api/v1/missing?secret=raw-query"), false);
    const cause = Object.assign(new Error("connection refused to db-host"), { code: "ECONNREFUSED" });
    respond(new ServiceUnavailableException(undefined, { cause }), false, "/api/v1/me/businesses");
    // interceptor가 맡은 응답은 finish 시점의 완료 로그가 있으므로 여기서 다시 남기면 두 줄이 된다.
    respond(new NotFoundException(), true, "/api/v1/auctions/:auctionId");

    const rejected = logger.records.filter((record) => record.event === "request_rejected");
    expect(rejected).toHaveLength(3);
    expect(rejected[0]).toMatchObject({
      level: "info",
      method: "GET",
      route: "/api/v1/auctions/:auctionId",
      status: 401,
      errorCode: "UNAUTHENTICATED",
    });
    expect(rejected[0]).not.toHaveProperty("errorName");
    expect(rejected[1]).toMatchObject({ route: "unmatched", status: 404, errorCode: "NOT_FOUND" });
    // 503만 원인 분류를 싣는다. 그래야 DB 장애와 인증을 켜지 않은 배포가 로그에서 갈린다.
    expect(rejected[2]).toMatchObject({
      status: 503,
      errorCode: "DEPENDENCY_UNAVAILABLE",
      causeClassification: "error",
      cause: { errorName: "Error", errorCode: "ECONNREFUSED" },
    });
    expect(logger.records.filter((record) => record.event === "request_defect")).toHaveLength(0);
    const serialized = JSON.stringify(logger.records);
    expect(serialized).not.toContain("raw-query");
    expect(serialized).not.toContain("db-host");
  });

  test("handler가 던진 503은 원인 class와 코드 자리를 남기고 message는 싣지 않는다", () => {
    const logger = new RecordingJsonLogger({
      buildSha: "c".repeat(40),
      clock: fixedClock(Temporal.Instant.from("2026-12-09T10:09:00Z")),
      write: () => undefined,
    });
    const filter = new ProblemDetailsFilter(logger);
    const response = {
      ...responseHeaders(),
      locals: {} as Record<string, unknown>,
      status() { return this; },
      type() { return this; },
      send() { return this; },
    };
    claimCompletionLog(response as never);
    class ProcurementDependencyUnavailable extends Error {}
    const root = new TypeError("Database ID must be a positive bigint: 사업자 9000000016");
    const wrapped = new ProcurementDependencyUnavailable("Procurement repository is unavailable", { cause: root });
    const request = { method: "GET", baseUrl: "", route: { path: "/api/v1/me/businesses/:businessId/area-analysis" } };
    filter.catch(new ServiceUnavailableException({ code: "DEPENDENCY_UNAVAILABLE" }, { cause: wrapped }), {
      switchToHttp: () => ({ getRequest: () => request, getResponse: () => response }),
    } as unknown as ArgumentsHost);

    const failures = logger.records.filter((record) => record.event === "request_dependency_unavailable");
    expect(failures).toHaveLength(1);
    expect(failures[0]).toMatchObject({
      level: "warn",
      route: "/api/v1/me/businesses/:businessId/area-analysis",
      errorClass: "ServiceUnavailableException",
      cause: { errorClass: "ProcurementDependencyUnavailable", cause: { errorName: "TypeError" } },
    });
    expect(String((failures[0] as { cause: { cause: { origin?: string } } }).cause.cause.origin)).toMatch(
      /^problem-details\.filter\.test\.ts:\d+$/,
    );
    // 완료 로그가 맡은 응답이라 거부 로그는 남기지 않는다.
    expect(logger.records.filter((record) => record.event === "request_rejected")).toHaveLength(0);
    const serialized = JSON.stringify(logger.records);
    expect(serialized).not.toContain("positive bigint");
    expect(serialized).not.toContain("9000000016");
  });
});
