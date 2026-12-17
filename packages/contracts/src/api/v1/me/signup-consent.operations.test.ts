import { describe, expect, test } from "bun:test";

import {
  accountInitializationCommandSchema,
  currentTermsEffectiveDate,
  mySignupConsentV1Operations,
} from "./signup-consent.operations";
import { meV1Operations } from "./operations";

describe("가입 동의·첫 화면 계약", () => {
  test("수신 동의와 첫 화면은 me 아래 두 주소를 읽기·쓰기로 나눠 쓴다", () => {
    expect(mySignupConsentV1Operations.getMyMarketingConsent.openApiPath).toBe("/api/v1/me/marketing-consent");
    expect(mySignupConsentV1Operations.putMyMarketingConsent.openApiPath).toBe("/api/v1/me/marketing-consent");
    expect(mySignupConsentV1Operations.getMyWelcome.openApiPath).toBe("/api/v1/me/welcome");
    expect(mySignupConsentV1Operations.markWelcomed.openApiPath).toBe("/api/v1/me/welcome");
    expect(mySignupConsentV1Operations.markWelcomed.problemStatuses).toEqual([401, 403, 500, 503]);
  });

  test("계정 만들기는 본문 없이도 받고 동의 본문은 지금 약관 시행일 꼴만 받는다", () => {
    const body = meV1Operations.initializeCurrentAccount.bodySchema;
    expect(body.safeParse(undefined).success).toBe(true);
    expect(body.safeParse({ termsConsent: { effectiveDate: currentTermsEffectiveDate } }).success).toBe(true);
    expect(body.safeParse({
      termsConsent: { effectiveDate: currentTermsEffectiveDate },
      marketingConsent: true,
    }).success).toBe(true);
    expect(accountInitializationCommandSchema.safeParse({ termsConsent: { effectiveDate: "2026/12/10" } }).success)
      .toBe(false);
    // 모르는 칸은 strict object가 거절한다. 동의를 다른 이름으로 보내 조용히 빠지는 일을 막는다.
    expect(accountInitializationCommandSchema.safeParse({ privacyConsent: true }).success).toBe(false);
  });
});
