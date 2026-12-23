import { describe, expect, test } from "bun:test";

import { publicHttpOperationRegistry } from "../../registry";
import { intakeV1Operations } from "./status.operations";
import { intakeStatusV1ResponseSchema } from "./status.response";

const status = intakeV1Operations.getIntakeStatus;

const lane = { state: "fresh", lastPublishedAt: "2026-12-14T01:00:00Z", runningSince: null } as const;

describe("getIntakeStatus operation 계약", () => {
  test("공개 registry가 이 operation을 한 번만 갖고 server가 구현한다", () => {
    const found = publicHttpOperationRegistry.filter((operation) => operation.operationId === "getIntakeStatus");
    expect(found.length).toBe(1);
    expect(found[0]?.implementationOwner).toBe("server");
  });

  test("새 resource intake 아래 versioned 경로가 파생되고 입력은 선택인 덧붙임 칸뿐이다(#1243)", () => {
    expect(status.method).toBe("get");
    expect(status.openApiPath).toBe("/api/v1/intake/status");
    expect(status.buildPath({})).toBe("/api/v1/intake/status");
    expect(status.buildPath({ query: { include: ["visible-through"] } })).toBe("/api/v1/intake/status?include=visible-through");
    expect(status.querySchema.parse(undefined)).toEqual({});
    expect(status.querySchema.safeParse({ include: "as-of" }).success).toBe(false);
  });

  test("모르는 덧붙임 값은 400, 미로그인은 401, 원장을 못 읽으면 503 Problem이다", () => {
    expect(status.successStatuses).toEqual([200]);
    expect(status.problemStatuses).toEqual([400, 401, 500, 503]);
  });

  test("활성 build가 담은 마지막 수집 회차 시각은 물은 응답에만 있는 선택 칸이다(#1243)", () => {
    const base = { notices: lane, results: lane, asOf: "2026-12-14T01:20:00Z" };
    expect(intakeStatusV1ResponseSchema.parse({ ...base, visible: { openAuctionBuildId: "42", roundSummaryBuildId: "43" } }).visible)
      .not.toHaveProperty("resultsThrough");
    const asked = { openAuctionBuildId: "42", roundSummaryBuildId: "43", noticesThrough: null, resultsThrough: "2026-12-13T23:30:00Z" };
    expect(intakeStatusV1ResponseSchema.parse({ ...base, visible: asked }).visible).toEqual(asked);
  });

  test("갈래 둘·활성 build·읽은 시각을 싣고 build id는 10진 문자열이다", () => {
    const parsed = intakeStatusV1ResponseSchema.parse({
      notices: lane,
      results: { state: "collecting", lastPublishedAt: null, runningSince: "2026-12-14T01:05:00Z" },
      visible: { openAuctionBuildId: "42", roundSummaryBuildId: null },
      asOf: "2026-12-14T01:20:00Z",
    });
    expect(parsed.results.state).toBe("collecting");
    expect(() => intakeStatusV1ResponseSchema.parse({
      notices: lane,
      results: lane,
      visible: { openAuctionBuildId: 42, roundSummaryBuildId: null },
      asOf: "2026-12-14T01:20:00Z",
    })).toThrow();
  });

  test("서버가 정한 네 상태 밖의 값과 화면용 문턱 숫자는 받지 않는다", () => {
    const base = { notices: lane, results: lane, visible: { openAuctionBuildId: null, roundSummaryBuildId: null }, asOf: "2026-12-14T01:20:00Z" };
    expect(() => intakeStatusV1ResponseSchema.parse({ ...base, notices: { ...lane, state: "stale" } })).toThrow();
    expect(() => intakeStatusV1ResponseSchema.parse({ ...base, notices: { ...lane, lateAfterMinutes: 30 } })).toThrow();
  });
});
