import { describe, expect, test } from "bun:test";

import { learnedFirmOf } from "./account-learned-firm";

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
