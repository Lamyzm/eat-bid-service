import { BadRequestException } from "@nestjs/common";
import { describe, expect, test } from "bun:test";
import { FieldReportingSchemaPipe, InvalidFieldsException } from "./standard-schema.pipe";

describe("Standard Schema request·response 경계", () => {
  test("request validation이 유효하지 않은 값을 거부한다", async () => {
    const module = await import("./standard-schema.pipe").catch(() => undefined);
    expect(module, "Standard Schema pipe must exist").toBeDefined();
    const schema = {
      "~standard": {
        version: 1 as const,
        vendor: "test",
        validate: (value: unknown) => typeof value === "string"
          ? { value }
          : { issues: [{ message: "expected string" }] },
      },
    };
    const pipe = new module!.StandardSchemaPipe(schema);
    await expect(pipe.transform(42)).rejects.toBeInstanceOf(BadRequestException);
  });

  test("response validation이 추가 field를 유출하지 않고 fail-closed한다", async () => {
    const module = await import("./response-schema.interceptor").catch(() => undefined);
    expect(module, "response schema interceptor must exist").toBeDefined();
    const result = await module!.validateResponse({ ok: true, secret: "must-not-leak" }, {
      "~standard": {
        version: 1 as const,
        vendor: "test",
        validate: (value: unknown) => {
          const record = value as Record<string, unknown>;
          return Object.keys(record).length === 1 && record.ok === true
            ? { value }
            : { issues: [{ message: "unexpected response field" }] };
        },
      },
    }).catch((error: unknown) => error);
    expect(result).toBeInstanceOf(Error);
    expect(JSON.stringify(result)).not.toContain("must-not-leak");
  });

  test("틀린 칸을 알리기로 한 요청은 칸 이름만 정한 순서로 싣고 값과 이유는 싣지 않는다", async () => {
    const issues = [
      { message: "secret-value is invalid", path: [{ key: "phone" }] },
      { message: "required", path: ["name"] },
      { message: "again", path: ["name", 0] },
      { message: "unknown field", path: ["injected"] },
    ];
    const pipe = new FieldReportingSchemaPipe(failingWith(issues), ["name", "phone", "business"]);
    const error = await pipe.transform({}).then(() => null, (reason: unknown) => reason);
    expect(error).toBeInstanceOf(InvalidFieldsException);
    expect((error as InvalidFieldsException).invalidFields).toEqual(["name", "phone"]);
    expect(JSON.stringify(error)).not.toContain("secret-value");
    expect(JSON.stringify(error)).not.toContain("injected");
  });

  test("정한 칸으로 짚을 수 없는 오류는 칸 이름 없는 400이다", async () => {
    const pipe = new FieldReportingSchemaPipe(failingWith([{ message: "expected object" }]), ["name"]);
    const error = await pipe.transform("깨진 본문").then(() => null, (reason: unknown) => reason);
    expect(error).toBeInstanceOf(BadRequestException);
    expect(error).not.toBeInstanceOf(InvalidFieldsException);
  });
});

function failingWith(issues: ReadonlyArray<{ readonly message: string; readonly path?: ReadonlyArray<PropertyKey | { readonly key: PropertyKey }> }>) {
  return { "~standard": { version: 1 as const, vendor: "test", validate: () => ({ issues }) } };
}
