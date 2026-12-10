import { describe, expect, test } from "bun:test";

import { judgeExtensionCompatibility } from "./extension-compatibility";

describe("확장 버전 판정", () => {
  test("스위치가 꺼져 있으면 아주 옛 버전도 받는다", () => {
    expect(judgeExtensionCompatibility("0.0.1", null)).toEqual({ verdict: "supported", minimumVersion: null });
  });

  test("최소 버전 미만만 업데이트를 요구하고 같은 버전은 받는다", () => {
    expect(judgeExtensionCompatibility("0.1.9", "0.2.0").verdict).toBe("update-required");
    expect(judgeExtensionCompatibility("0.2.0", "0.2.0").verdict).toBe("supported");
    // 문자열 비교였다면 "0.10.0" < "0.2.0"으로 막혔을 것이다.
    expect(judgeExtensionCompatibility("0.10.0", "0.2.0").verdict).toBe("supported");
  });
});
