import { describe, expect, test } from "bun:test";

import { operationBudgets } from "../../../operations/operation-budgets";
import { publicHttpOperationRegistry } from "../../registry";
import { intakeFeedQuerySchema, intakeFeedV1Operations } from "./feed.operations";
import { intakeFeedV1ResponseSchema } from "./feed.response";
import { intakeRegionMaxSigungus } from "./regions.response";

const operation = intakeFeedV1Operations.listIntakeFeed;
const lineage = {
  buildId: "43", sourceReleaseId: "0f5f5d3c-6a1b-4f2e-9c8d-1a2b3c4d5e6f", calcVersion: "mart-r13", computedAt: "2026-12-14T00:40:00Z",
  coverage: null, regionScheme: "eat:auction-location-sigungu",
} as const;
const region = {
  sido: { codeValueId: "11", code: "15", scheme: "eat:auction-location-sido", label: "경남" },
  sigungu: { codeValueId: "531", code: "653", scheme: "eat:auction-location-sigungu", label: "김해시" },
};
const base = { organization: { organizationId: "7001", label: "가온초등학교" }, region, baseAmount: { currency: "KRW", amount: "11200000.00" } };
const notice = { ...base, auctionAttemptId: "902", title: "가온초등학교 1월 김치 구매", itemLabel: "김치", closesAt: "2026-12-16T01:00:00Z", opensAt: null };
const result = {
  ...base, auctionAttemptId: "901", title: "가온초등학교 1월 축산물 구매", itemLabel: null, openedAt: "2026-12-14T01:00:00Z",
  winner: { supplierPartyId: "801", label: "가나푸드" }, awardedBidRate: { value: "90.1230", unit: "percentage-points" }, listCount: 12,
};
const response = {
  listedDay: "2026-12-14",
  groups: [
    { kind: "notices", arrivedAt: "2026-12-14T01:12:00.482113Z", count: 9, rows: [notice] },
    { kind: "results", arrivedAt: "2026-12-14T01:05:00Z", count: 1, rows: [result] },
  ],
  total: 10,
  before: null,
  meta: { asOf: "2026-12-14T01:13:00Z", day: "2026-12-14", lineage: { notices: lineage, results: lineage }, calculationVersion: "intake-national-1" },
};

const messagesOf = (query: Record<string, unknown>) => intakeFeedQuerySchema.safeParse(query).error?.issues.map((issue) => issue.message) ?? [];

describe("listIntakeFeed operation 계약(#1182)", () => {
  test("공개 registry가 한 번만 갖고 list 등급이며 intake 아래 목록 경로다", () => {
    expect(publicHttpOperationRegistry.filter((entry) => entry.operationId === "listIntakeFeed")).toHaveLength(1);
    expect(operationBudgets.listIntakeFeed?.tier).toBe("list");
    expect(operation.openApiPath).toBe("/api/v1/intake/feed");
    expect(operation.problemStatuses).toEqual([400, 401, 500, 503]);
  });

  test("새 공고 묶음과 결과 묶음을 한 목록에 섞고, 줄은 자기 갈래의 칸만 갖는다", () => {
    expect(intakeFeedV1ResponseSchema.parse(response) as unknown).toEqual(response);
    const swapped = { ...response, groups: [{ kind: "results", arrivedAt: "2026-12-14T01:05:00Z", count: 1, rows: [notice] }] };
    expect(intakeFeedV1ResponseSchema.safeParse(swapped).success).toBe(false);
    // 품목 라벨은 이 목록에서 늘 싣는다 — 없으면 화면이 공고 제목을 대신 보인다.
    const { itemLabel: _itemLabel, ...withoutItem } = notice;
    const missing = { ...response, groups: [{ kind: "notices", arrivedAt: "2026-12-14T01:12:00Z", count: 1, rows: [withoutItem] }] };
    expect(intakeFeedV1ResponseSchema.safeParse(missing).success).toBe(false);
  });

  test("build 뒤에 읽은 수집의 범위는 include=collected로 묻고 다른 거름과 함께 보낼 수 있다(#1344)", () => {
    expect(intakeFeedQuerySchema.parse({ include: "collected", kind: "results" })).toEqual({ include: ["collected"], kind: "results" });
    expect(intakeFeedQuerySchema.safeParse({ include: "lineage" }).success).toBe(false);
    const collected = { publicationCount: 1, publishedThrough: "2026-12-14T01:05:00Z" };
    expect(intakeFeedV1ResponseSchema.parse({ ...response, meta: { ...response.meta, collected } }).meta.collected).toEqual(collected);
  });

  test("시군구 하나도 배열로 펴고, 시도 없이 보낸 시군구는 400이다", () => {
    expect(intakeFeedQuerySchema.parse({ sido: "11", sigungu: "531" }).sigungu).toEqual(["531"]);
    expect(intakeFeedQuerySchema.parse({ sido: "11", sigungu: ["531", "532"] }).sigungu).toEqual(["531", "532"]);
    expect(messagesOf({ sigungu: ["531"] })).toEqual(["시군구는 시도와 함께 고릅니다."]);
    // 지역 건수 응답이 한 시도에 싣는 시군구는 모두 고를 수 있다.
    const codes = Array.from({ length: intakeRegionMaxSigungus + 1 }, (_, index) => String(index + 1));
    expect(intakeFeedQuerySchema.safeParse({ sido: "11", sigungu: codes.slice(1) }).success).toBe(true);
    expect(intakeFeedQuerySchema.safeParse({ sido: "11", sigungu: codes }).success).toBe(false);
  });

  test("묶음 하나를 읽을 때는 갈래가 있어야 하고 다음 쪽 읽기와 섞지 않는다", () => {
    const group = "2026-12-14T01:12:00.482113Z";
    expect(intakeFeedQuerySchema.parse({ kind: "notices", group, after: "902" })).toEqual({ kind: "notices", group, after: "902" });
    expect(messagesOf({ group })).toEqual(["묶음 하나를 읽을 때는 갈래를 함께 보냅니다."]);
    expect(messagesOf({ kind: "notices", group, before: group })).toEqual(["묶음 하나와 다음 쪽은 함께 읽지 않습니다."]);
    expect(messagesOf({ after: "902" })).toEqual(["이어 읽을 줄은 묶음과 함께 보냅니다."]);
  });
});
