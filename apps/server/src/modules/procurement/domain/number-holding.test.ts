import { describe, expect, test } from "bun:test";
import { Temporal } from "@eatbid/domain";

import { awaitsNumberLink, learnedFirmOf, numberHolder, numberLinkCancelDeadline } from "./number-holding";

const first = { workspaceId: 1n, registeredBusinessId: 10n };
const later = { workspaceId: 5n, registeredBusinessId: 50n };

describe("번호의 연결 계정", () => {
  test("결정이 없으면 먼저 등록한 계정이 받는다", () => {
    expect(numberHolder([first, later], null)).toBe(1n);
  });

  test("결정이 있으면 결정한 계정이 받는다", () => {
    expect(numberHolder([first, later], 5n)).toBe(5n);
  });

  test("등록이 없고 결정도 없으면 아무도 받지 않는다", () => {
    expect(numberHolder([], null)).toBeNull();
  });
});

describe("연결 계정을 기다리는 쪽", () => {
  test("결정 전에 늦게 등록한 계정만 기다린다", () => {
    expect(awaitsNumberLink(5n, [first, later], null)).toBe(true);
    expect(awaitsNumberLink(1n, [first, later], null)).toBe(false);
  });

  test("결정이 있거나 등록이 한 계정뿐이면 아무도 기다리지 않는다", () => {
    expect(awaitsNumberLink(5n, [first, later], 1n)).toBe(false);
    expect(awaitsNumberLink(1n, [first, { workspaceId: 1n, registeredBusinessId: 11n }], null)).toBe(false);
  });
});

describe("계정의 학습 업체", () => {
  const ottogi = { registeredBusinessId: 1n, supplierPartyId: 100n, holds: true };
  const cheongsol = { registeredBusinessId: 2n, supplierPartyId: 1946n, holds: true };

  test("지정 업체가 값을 받는 사업장이면 그 업체다", () => {
    expect(learnedFirmOf([ottogi, cheongsol], 1946n)).toEqual({ supplierPartyId: 1946n, source: "designated" });
  });

  test("지정이 없으면 값을 받는 첫 등록 사업장이다", () => {
    expect(learnedFirmOf([ottogi, cheongsol], null)).toEqual({ supplierPartyId: 100n, source: "first-business" });
  });

  test("지정 업체를 다른 계정에 넘겼으면 남은 첫 사업장으로 옮긴다", () => {
    const moved = { ...cheongsol, holds: false };
    expect(learnedFirmOf([ottogi, moved], 1946n)).toEqual({ supplierPartyId: 100n, source: "first-business" });
  });

  test("업체가 이어지지 않은 사업장과 넘긴 사업장은 건너뛴다", () => {
    const unlinked = { registeredBusinessId: 0n, supplierPartyId: null, holds: true };
    const gone = { ...ottogi, holds: false };
    expect(learnedFirmOf([unlinked, gone, cheongsol], null)).toEqual({ supplierPartyId: 1946n, source: "first-business" });
    expect(learnedFirmOf([unlinked, gone], null)).toBeNull();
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
