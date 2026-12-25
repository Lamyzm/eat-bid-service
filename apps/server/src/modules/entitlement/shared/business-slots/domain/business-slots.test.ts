import { describe, expect, test } from "bun:test";

import { slotsToSaveOnGrant } from "./business-slots";

describe("이용권을 새로 줄 때 저장할 칸 수", () => {
  test("정한 적이 없고 값을 보내지 않으면 등록된 사업장 수이고, 0곳이면 1이다", () => {
    expect(slotsToSaveOnGrant({ slots: null, activeBusinessCount: 4 }, undefined)).toBe(4);
    expect(slotsToSaveOnGrant({ slots: null, activeBusinessCount: 0 }, undefined)).toBe(1);
  });

  test("운영자가 보낸 값은 등록된 사업장 수보다 적어도 그대로 저장한다", () => {
    expect(slotsToSaveOnGrant({ slots: null, activeBusinessCount: 4 }, 2)).toBe(2);
    expect(slotsToSaveOnGrant({ slots: 5, activeBusinessCount: 4 }, 3)).toBe(3);
  });

  test("이미 정한 칸 수는 값을 보내지 않았거나 같은 값이면 다시 저장하지 않는다", () => {
    expect(slotsToSaveOnGrant({ slots: 5, activeBusinessCount: 7 }, undefined)).toBeNull();
    expect(slotsToSaveOnGrant({ slots: 5, activeBusinessCount: 7 }, 5)).toBeNull();
  });
});
