import { describe, expect, test } from "bun:test";
import { isAccountInitializationRace } from "./drizzle-account-repository";

const race = (constraint: string) => ({ code: "23505", constraint_name: constraint });

describe("계정 초기화 경쟁 판별", () => {
  test("driver 오류가 감싸여 있어도 초기화가 다투는 두 제약의 23505를 찾아낸다", () => {
    // Drizzle은 driver 오류를 DrizzleQueryError로 감싼다. 최상위 code만 보면 동시 초기화에서 진 트랜잭션이
    // 재시도 대신 의존성 장애로 처리된다.
    expect(isAccountInitializationRace(race("identity_subject_provider_issuer_subject_key"))).toBe(true);
    expect(isAccountInitializationRace(Object.assign(new Error("query failed"), {
      cause: Object.assign(new Error("duplicate key"), race("principal_default_workspace_pkey")),
    }))).toBe(true);
    expect(isAccountInitializationRace({ cause: { cause: race("identity_subject_provider_issuer_subject_key") } })).toBe(true);
  });

  test("다른 제약의 unique 위반이나 다른 실패를 경쟁으로 오인하지 않는다", () => {
    // 모르는 제약을 어긴 것은 경쟁이 아니라 결함이다. 다시 돌리면 결함을 한 번 더 숨긴다.
    expect(isAccountInitializationRace(race("workspace_membership_pkey"))).toBe(false);
    expect(isAccountInitializationRace({ code: "23505" })).toBe(false);
    expect(isAccountInitializationRace({ code: "23503", constraint_name: "identity_subject_provider_issuer_subject_key" }))
      .toBe(false);
    expect(isAccountInitializationRace(new Error("boom"))).toBe(false);
    expect(isAccountInitializationRace(null)).toBe(false);
  });
});
