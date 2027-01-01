import type { CallHandler, ExecutionContext } from "@nestjs/common";
import type { Reflector } from "@nestjs/core";
import { describe, expect, test } from "bun:test";
import { firstValueFrom, of } from "rxjs";

import { ResponseSchemaInterceptor } from "./response-schema.interceptor";
import type { StandardSchema } from "./standard-schema.pipe";

/** 응답이 나온 때와 그때까지 밀려 있던 다른 요청 가운데 무엇이 먼저였는지다. `validating`은 검사가 걸리는 시간(밀리초)이다. */
async function orderAfter(validating: number): Promise<string[]> {
  const schema: StandardSchema = { "~standard": { version: 1, vendor: "test", validate: (value: unknown) => {
    const until = performance.now() + validating;
    while (performance.now() < until);
    return { value };
  } } };
  const interceptor = new ResponseSchemaInterceptor({ getAllAndOverride: () => schema } as unknown as Reflector);
  const context = { getHandler: () => null, getClass: () => null } as unknown as ExecutionContext;
  const order: string[] = [];
  setImmediate(() => order.push("다른 요청"));
  expect(await firstValueFrom(interceptor.intercept(context, { handle: () => of("몸") } satisfies CallHandler))).toBe("몸");
  order.push("응답");
  await new Promise((resolve) => setImmediate(resolve));
  return order;
}

describe("응답 검사 뒤의 차례", () => {
  test("검사가 오래 걸린 큰 응답은 글자로 바꾸기 전에 다른 요청에 차례를 준다", async () => {
    expect(await orderAfter(10)).toEqual(["다른 요청", "응답"]);
  });

  test("금방 검사한 응답은 줄을 서지 않고 바로 나간다", async () => {
    expect(await orderAfter(0)).toEqual(["응답", "다른 요청"]);
  });
});
