// 새 계정에 가입 정보가 필요한지, 지금 약관에 동의했는지를 저장소 없이 고정한다. 함께 저장되는지는 signup.integration.test가 본다.
import { describe, expect, test } from "bun:test";
import { currentTermsEffectiveDate } from "@eatbid/contracts";

import type { ResolvedPrincipal } from "../../../platform/auth/principal-reader";
import { EffectRunner } from "../../../platform/effect/effect-runner";
import type { AccountRepository, InitializeAccountInput, SignupDetails } from "./account-repository";
import {
  ConsentedTermsStale,
  InitializeCurrentAccount,
  SignupDetailsRequired,
  signupDetailsPolicy,
  type SignupDetailsPolicy,
} from "./initialize-current-account";

const signup: SignupDetails = {
  termsEffectiveDate: currentTermsEffectiveDate,
  contactName: "홍길동",
  phoneNumber: "010-0000-0000",
  businessNumber: "9000000016",
};
const principal = { principalId: 11n, workspace: { workspaceId: 7n, name: "내 워크스페이스", role: "owner" } } as ResolvedPrincipal;

async function run(options: { readonly existing: boolean; readonly policy?: SignupDetailsPolicy; readonly signup?: SignupDetails }) {
  const created: InitializeAccountInput[] = [];
  const repository = {
    findPrincipalBySubject: async () => (options.existing ? principal : null),
    initializeAccount: async (input: InitializeAccountInput) => { created.push(input); return principal; },
  } as unknown as AccountRepository;
  const outcome = await new EffectRunner()
    .run(new InitializeCurrentAccount(repository, options.policy).execute("subject", options.signup))
    .then((value: unknown) => value, (error: unknown) => error);
  return { created, outcome };
}

describe("가입 정보 판정", () => {
  test("지금은 본문 없이 부르는 옛 화면도 계정을 만든다", async () => {
    expect(signupDetailsPolicy).toBe("optional");
    const { created, outcome } = await run({ existing: false });
    expect(outcome).toEqual(principal);
    expect(created).toHaveLength(1);
    expect(created[0]).not.toHaveProperty("signup");
  });

  test("필수로 바꾸면 가입 정보 없는 새 계정만 거절하고, 이미 있는 계정은 그대로 돌려준다", async () => {
    const refused = await run({ existing: false, policy: "required" });
    expect(refused.outcome).toBeInstanceOf(SignupDetailsRequired);
    expect(refused.created).toEqual([]);

    const returning = await run({ existing: true, policy: "required" });
    expect(returning).toEqual({ created: [], outcome: principal });
  });

  test("가입 정보를 받으면 두 정책 모두 계정과 함께 저장하게 넘긴다", async () => {
    for (const policy of ["optional", "required"] as const) {
      const { created } = await run({ existing: false, policy, signup });
      expect(created).toMatchObject([{ subject: "subject", signup }]);
    }
  });

  test("지금 약관이 아닌 시행일의 동의는 저장하지 않고 거절하되, 이미 있는 계정은 막지 않는다", async () => {
    const stale = { ...signup, termsEffectiveDate: "2026-01-01" };
    const refused = await run({ existing: false, signup: stale });
    expect(refused.outcome).toBeInstanceOf(ConsentedTermsStale);
    expect(refused.created).toEqual([]);
    expect((await run({ existing: true, signup: stale })).outcome).toEqual(principal);
  });
});
