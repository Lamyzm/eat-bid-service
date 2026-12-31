import { describe, expect, test } from "bun:test";

import { MY_HOME_INCLUDES, myHomeIncludeSchema } from "./home.operations";

describe("홈 집계의 덧붙임 칸(#1182, #1344)", () => {
  test("덧붙임 값 하나도 배열로 펴고 여럿을 함께 보낼 수 있다", () => {
    expect(myHomeIncludeSchema.parse("collected")).toEqual(["collected"]);
    expect(myHomeIncludeSchema.parse(["region", "collected"])).toEqual(["region", "collected"]);
    expect(MY_HOME_INCLUDES).toEqual(["region", "collected", "closing-today"]);
  });

  test("모르는 덧붙임 값과 빈 목록은 받지 않는다", () => {
    expect(myHomeIncludeSchema.safeParse("lineage").success).toBe(false);
    expect(myHomeIncludeSchema.safeParse([]).success).toBe(false);
  });
});
