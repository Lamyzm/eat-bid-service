import { describe, expect, test } from "bun:test";

import { publicHttpOperationRegistry } from "../../registry";
import { myReadinessV1Operations, myReadinessV1ResponseSchema } from "./readiness.operations";

const getMyReadiness = myReadinessV1Operations.getMyReadiness;
const business = { businessId: "11", firstEatObservedAt: "2026-12-11T01:02:03Z" };

describe("내 준비 상태 조회 계약", () => {
  test("server 소유 GET 하나가 me 아래 경로로 registry에 한 번 있다", () => {
    expect(getMyReadiness.method).toBe("get");
    expect(getMyReadiness.path).toBe("/api/v1/me/readiness");
    const found = publicHttpOperationRegistry.filter((operation) => operation.operationId === "getMyReadiness");
    expect(found.length).toBe(1);
    expect(found[0]?.implementationOwner).toBe("server");
  });

  test("읽기 실패는 503 Problem으로 계약에 있다", () => {
    expect(Object.keys(getMyReadiness.problemResponses)).toContain("503");
  });

  test("이용권 상태 셋과 사업장 연결 전·연결됨을 받는다", () => {
    const cases = [
      { businesses: [], pass: { state: "none" } },
      { businesses: [business], pass: { state: "active", expiresOn: "2027-01-10", endingSoon: false } },
      { businesses: [business, { businessId: "12", firstEatObservedAt: null }], pass: { state: "active", expiresOn: "2026-12-15", endingSoon: true } },
      { businesses: [{ businessId: "12", firstEatObservedAt: null }], pass: { state: "ended", expiresOn: "2026-12-01" } },
    ];
    for (const body of cases) expect(myReadinessV1ResponseSchema.safeParse(body).success, JSON.stringify(body)).toBe(true);
  });

  test("상태와 맞지 않는 이용권 칸은 받지 않는다", () => {
    const wrong = [
      { state: "active", expiresOn: null, endingSoon: false },
      { state: "active", expiresOn: "2027-01-10" },
      { state: "none", expiresOn: "2027-01-10" },
      { state: "ended", expiresOn: "2026-12-01", endingSoon: true },
      { state: "ending", expiresOn: "2026-12-15" },
    ];
    for (const pass of wrong) expect(myReadinessV1ResponseSchema.safeParse({ businesses: [], pass }).success, JSON.stringify(pass)).toBe(false);
  });

  test("만료일은 KST 달력일, 첫 관측은 시각으로만 받는다", () => {
    expect(myReadinessV1ResponseSchema.safeParse({ businesses: [], pass: { state: "ended", expiresOn: "2026-12-01T00:00:00Z" } }).success).toBe(false);
    expect(myReadinessV1ResponseSchema.safeParse({ businesses: [{ businessId: "11", firstEatObservedAt: "2026-12-11" }], pass: { state: "none" } }).success).toBe(false);
  });

  test("사업장 이름이나 자리 같은 다른 key는 싣지 않는다", () => {
    expect(myReadinessV1ResponseSchema.safeParse({ businesses: [{ ...business, name: "청솔푸드" }], pass: { state: "none" } }).success).toBe(false);
    expect(myReadinessV1ResponseSchema.safeParse({ businesses: [], pass: { state: "none" }, seats: [] }).success).toBe(false);
  });
});
