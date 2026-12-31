import { describe, expect, test } from "bun:test";

import { seatAreasOf } from "./seat-area";

const sido = (prefix: string, ...parts: readonly string[]) => ({
  all: { code: `${prefix}000` },
  parts: parts.map((part) => ({ code: `${prefix}${part}` })),
});
const codesOf = (prefix: string, ...parts: readonly string[]) => seatAreasOf(sido(prefix, ...parts)).map((area) => area.code);

describe("자리로 고를 수 있는 지역", () => {
  test("여덟 시도는 시군구 코드가 있어도 시도 전체 하나만 고른다", () => {
    for (const prefix of ["01", "02", "03", "04", "06", "07", "16", "17"]) {
      expect(codesOf(prefix, "101", "102")).toEqual([`${prefix}000`]);
    }
  });

  test("나머지 시도는 시군구만 고르고 시도 전체는 고르지 못한다", () => {
    expect(codesOf("15", "653", "654")).toEqual(["15653", "15654"]);
    expect(codesOf("18", "101")).toEqual(["18101"]);
  });

  test("시군구 코드가 없는 옛 시도는 고를 자리가 없다", () => {
    expect(codesOf("05")).toEqual([]);
    expect(codesOf("13")).toEqual([]);
  });
});
