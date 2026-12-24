import { describe, expect, test } from "bun:test";

import { floorGapPoints } from "./floor-gap-points";

describe("하한과의 거리 글", () => {
  test("빈 글과 0에서 시작하는 차이 글을 받는다", () => {
    for (const value of ["", "0", "0,3,12,85", "17"]) expect<string>(floorGapPoints(value)).toBe(value);
  });

  test("같은 칸이 두 번 나오거나 음수·소수·빈 칸이 있으면 거절한다", () => {
    for (const value of ["0,0", "3,0", "-1", "1.5", "1,", ",1", "1, 2", "01,02x"]) expect(() => floorGapPoints(value)).toThrow(RangeError);
  });
});
