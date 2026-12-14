import { describe, expect, test } from "bun:test";
import { baseRelativeBidRate, canonicalDecimal } from "@eatbid/domain";

import { percentagePointDifference, rateDifference } from "./percentage-point-difference";

const rate = (text: string) => baseRelativeBidRate(canonicalDecimal(text, 4));

describe("부호 있는 %p 차(내 값 − 낙찰 값)", () => {
  test("소수 넷째까지 부동소수 없이 정확히 빼고 음수를 그대로 낸다", () => {
    expect(rateDifference(rate("90.1234"), rate("90.0034"))).toBe(percentagePointDifference("0.1200"));
    expect(rateDifference(rate("89.9999"), rate("90.0001"))).toBe(percentagePointDifference("-0.0002"));
    expect(rateDifference(rate("100.1000"), rate("88.0000"))).toBe(percentagePointDifference("12.1000"));
  });

  test("같은 값의 차는 0.0000 하나이고 -0.0000은 만들지 않는다", () => {
    expect(rateDifference(rate("90.5000"), rate("90.5000"))).toBe(percentagePointDifference("0.0000"));
    expect(() => percentagePointDifference("-0.0000")).toThrow(RangeError);
  });

  test("소수 넷째를 넘는 꼴은 반올림하지 않고 끊는다", () => {
    expect(() => percentagePointDifference("0.12345")).toThrow(RangeError);
    expect(() => percentagePointDifference("1.2")).toThrow(RangeError);
  });
});
