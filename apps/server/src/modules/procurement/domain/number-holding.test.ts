import { describe, expect, test } from "bun:test";
import { Temporal } from "@eatbid/domain";

import { learnedFirmOf, numberLinkCancelDeadline } from "./number-holding";

describe("계정의 학습 업체", () => {
  const yeoubi = { registeredBusinessId: 1n, supplierPartyId: 100n };
  const haedeul = { registeredBusinessId: 2n, supplierPartyId: 8001n };

  test("지정 업체가 등록한 사업장이면 그 업체다", () => {
    expect(learnedFirmOf([yeoubi, haedeul], 8001n)).toEqual({ supplierPartyId: 8001n, source: "designated" });
  });

  test("지정이 없으면 첫 등록 사업장의 업체다", () => {
    expect(learnedFirmOf([yeoubi, haedeul], null)).toEqual({ supplierPartyId: 100n, source: "first-business" });
  });

  test("지정한 업체의 사업장을 뺐으면 남은 첫 사업장으로 옮긴다", () => {
    expect(learnedFirmOf([yeoubi], 8001n)).toEqual({ supplierPartyId: 100n, source: "first-business" });
  });

  test("업체가 이어지지 않은 사업장은 건너뛴다", () => {
    const unlinked = { registeredBusinessId: 0n, supplierPartyId: null };
    expect(learnedFirmOf([unlinked, haedeul], null)).toEqual({ supplierPartyId: 8001n, source: "first-business" });
    expect(learnedFirmOf([unlinked], null)).toBeNull();
  });
});

describe("연결 결정 취소 기한", () => {
  test("KST로 정한 날의 다음 자정이다", () => {
    // 2026-12-09 23:30 KST
    expect(numberLinkCancelDeadline(Temporal.Instant.from("2026-12-09T14:30:00Z")).toString())
      .toBe("2026-12-09T15:00:00Z");
    // 2026-12-10 00:10 KST는 다음 날이라 기한도 하루 뒤다.
    expect(numberLinkCancelDeadline(Temporal.Instant.from("2026-12-09T15:10:00Z")).toString())
      .toBe("2026-12-10T15:00:00Z");
  });
});
