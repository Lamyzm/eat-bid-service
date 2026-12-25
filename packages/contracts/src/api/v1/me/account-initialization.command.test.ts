import { describe, expect, test } from "bun:test";
import { z } from "zod";

import {
  accountInitializationCommandSchema,
  accountInitializationFields,
  accountInitializationProblemSchema,
  currentTermsEffectiveDate,
} from "./account-initialization.command";
import { meV1Operations } from "./operations";

const command = {
  termsEffectiveDate: currentTermsEffectiveDate,
  contactName: "홍길동",
  phoneNumber: "010-1234-5678",
  businessNumber: "9000000016",
};

function rejectedFields(input: unknown): readonly PropertyKey[] {
  const parsed = accountInitializationCommandSchema.safeParse(input);
  return parsed.success ? [] : [...new Set(parsed.error.issues.map((issue) => issue.path[0] ?? "(본문)"))];
}

describe("가입 요청 본문", () => {
  test("본문이 있으면 네 칸이 모두 있어야 하고 모르는 칸은 받지 않는다", () => {
    expect(accountInitializationCommandSchema.parse(command)).toEqual(command);
    for (const field of accountInitializationFields) {
      const { [field]: _omitted, ...rest } = command;
      expect(rejectedFields(rest), field).toEqual([field]);
    }
    expect(rejectedFields({})).toEqual([...accountInitializationFields]);
    expect(rejectedFields({ ...command, marketingConsent: true })).toEqual(["(본문)"]);
  });

  test("사람이 적은 번호와 이름 표기를 저장 꼴로 맞춘다", () => {
    expect(accountInitializationCommandSchema.parse({
      ...command, contactName: "  홍길동 ", phoneNumber: "010 1234 5678", businessNumber: "900-00-00016",
    })).toEqual(command);
  });

  test("꼴이 틀린 칸은 모두 한 번에 짚는다", () => {
    expect(rejectedFields({
      termsEffectiveDate: "2026.12.10", contactName: "   ", phoneNumber: "010-12", businessNumber: "9000000017",
    })).toEqual([...accountInitializationFields]);
    expect(rejectedFields({ ...command, contactName: "가".repeat(51) })).toEqual(["contactName"]);
    // 줄바꿈과 NUL은 이름이 아니다. NUL은 PostgreSQL text가 받지 못해, 여기서 막지 않으면 400이 아니라 503이 된다.
    expect(rejectedFields({ ...command, contactName: "홍\n길동" })).toEqual(["contactName"]);
    expect(rejectedFields({ ...command, contactName: "홍\u0000길동" })).toEqual(["contactName"]);
    expect(rejectedFields({ ...command, contactName: "홍\u2028길동" })).toEqual(["contactName"]);
    // 글자가 하나도 없으면 부를 이름이 없다. 화면에는 빈칸이나 번호로 보인다.
    for (const contactName of ["\u200b", "010-1234-5678", "-"]) {
      expect(rejectedFields({ ...command, contactName }), JSON.stringify(contactName)).toEqual(["contactName"]);
    }
    for (const contactName of ["김", "홍길동 2호점", "Kim O'Neil"]) {
      expect(rejectedFields({ ...command, contactName }), contactName).toEqual([]);
    }
  });

  test("가입 화면이 이 schema에서 약관 칸만 빼거나 바꿔 폼 schema를 만들 수 있다", () => {
    const { termsEffectiveDate: _omitted, ...typed } = command;
    const form = accountInitializationCommandSchema.omit({ termsEffectiveDate: true });
    expect(form.parse(typed)).toEqual(typed);
    expect(form.safeParse(command).success).toBe(false);

    const withConsent = form.safeExtend({ termsAgreed: z.literal(true) });
    expect(withConsent.parse({ ...typed, termsAgreed: true })).toEqual({ ...typed, termsAgreed: true });
    // 칸 규칙은 그대로 따라온다. 화면이 규칙을 다시 적지 않는다.
    expect(withConsent.safeParse({ ...typed, phoneNumber: "010-12", termsAgreed: false }).error?.issues.map(({ path }) => path[0]))
      .toEqual(["phoneNumber", "termsAgreed"]);
  });

  test("본문 없는 옛 화면의 요청을 계약이 받는다", () => {
    expect(meV1Operations.initializeCurrentAccount.bodySchema.parse(undefined)).toBeUndefined();
  });
});

describe("가입 요청의 400 응답", () => {
  const problem = {
    type: "https://eatbid.dev/problems/validation-error",
    title: "Request validation failed",
    status: 400,
    code: "VALIDATION_ERROR",
    requestId: "request-1",
  } as const;

  test("틀린 칸 이름만 싣고 칸으로 짚을 수 없으면 비운다", () => {
    expect(accountInitializationProblemSchema.parse(problem)).toEqual(problem);
    expect(accountInitializationProblemSchema.parse({ ...problem, invalidFields: ["phoneNumber"] }).invalidFields)
      .toEqual(["phoneNumber"]);
    expect(accountInitializationProblemSchema.safeParse({ ...problem, invalidFields: [] }).success).toBe(false);
    expect(accountInitializationProblemSchema.safeParse({ ...problem, invalidFields: ["marketingConsent"] }).success).toBe(false);
    expect(accountInitializationProblemSchema.safeParse({ ...problem, detail: "010-12" }).success).toBe(false);
  });
});
