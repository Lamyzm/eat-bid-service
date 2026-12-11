import { describe, expect, test } from "bun:test";
import { fixedClock, Temporal } from "@eatbid/domain";

import { AdministerFirmNameClosures } from "./administer-firm-name-closures";
import { ProcurementDependencyUnavailable } from "./failures";
import type { FirmNameClosureChange, FirmNameClosureRecordResult, FirmNameClosureStore } from "./firm-name-closure-store";
import { OperatorFirmNotFound } from "./operator-firms";

const now = Temporal.Instant.from("2026-12-11T01:02:03Z");

function storeAnswering(result: FirmNameClosureRecordResult | Error, seen: FirmNameClosureChange[] = []): FirmNameClosureStore {
  return {
    record: async (change) => {
      seen.push(change);
      if (result instanceof Error) throw result;
      return result;
    },
    isClosed: async () => false,
  };
}

describe("운영자의 업체 이름 닫기·되돌리기", () => {
  test("닫기는 확인 방법과 처리한 운영자·시각을 기록 말로 옮긴다", async () => {
    const seen: FirmNameClosureChange[] = [];
    const outcome = await new AdministerFirmNameClosures(storeAnswering({ kind: "recorded" }, seen), fixedClock(now))
      .set(11n, 3n, { state: "closed", verification: "business-registration-number", reason: "대표 본인 요청" });
    expect(outcome).toEqual({ supplierPartyId: 3n, closed: true, changed: true });
    expect(seen).toEqual([{
      kind: "closed", supplierPartyId: 3n, verification: "business_registration_number",
      reason: "대표 본인 요청", actorPrincipalId: 11n, occurredAt: now,
    }]);
  });

  test("이미 그 상태면 바뀌지 않았다고 답한다", async () => {
    const outcome = await new AdministerFirmNameClosures(storeAnswering({ kind: "unchanged" }), fixedClock(now))
      .set(11n, 3n, { state: "reopened", reason: "운영자 정정" });
    expect(outcome).toEqual({ supplierPartyId: 3n, closed: false, changed: false });
  });

  test("없는 업체와 저장 장애를 다른 실패로 나눈다", async () => {
    const closing = { state: "reopened", reason: "정정" } as const;
    await new AdministerFirmNameClosures(storeAnswering({ kind: "firm-not-found" }), fixedClock(now)).set(11n, 3n, closing).then(
      () => { throw new Error("성공하면 안 된다"); },
      (error: unknown) => expect(error).toBeInstanceOf(OperatorFirmNotFound),
    );
    await new AdministerFirmNameClosures(storeAnswering(new Error("연결 끊김")), fixedClock(now)).set(11n, 3n, closing).then(
      () => { throw new Error("성공하면 안 된다"); },
      (error: unknown) => expect(error).toBeInstanceOf(ProcurementDependencyUnavailable),
    );
  });
});
