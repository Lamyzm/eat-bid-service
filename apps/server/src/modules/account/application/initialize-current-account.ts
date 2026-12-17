/**
 * @module 책임: provider 세션 하나를 app의 principal·identity·개인 워크스페이스로 멱등하게 만들고, 새로 만들 때 받은 가입 동의를 함께 남긴다.
 *
 * 이 use case가 존재하는 이유는 provider hook이 원자 경계를 주지 못하기 때문이다. pinned Better Auth
 * 1.7.2의 `queueAfterTransactionHook`은 provider transaction이 commit된 뒤 hook을 실행한다. hook에서
 * principal을 만들면 hook 실패가 "계정은 있는데 app 관계가 없는" 상태로 굳고, 그 사용자는 이미 존재하는
 * user라 재로그인해도 hook이 다시 돌지 않아 스스로 복구할 수 없다. 명시적 command는 몇 번을 불러도
 * 같은 결과이고 그 자체가 복구 경로다(ADR 0032 §2).
 */
import { Effect } from "effect";
import { currentTermsEffectiveDate, type AccountInitializationCommand } from "@eatbid/contracts";
import type { ResolvedPrincipal } from "../../../platform/auth/principal-reader";
import {
  AccountDependencyUnavailable,
  TermsVersionStale,
  type AccountRepository,
  type SignupConsentRecord,
} from "./account-repository";

/**
 * 혼자 쓰는 사용자에게 조직 이름을 먼저 묻지 않는다. 그 화면은 아무 정보도 얻지 못하면서 가입을 한 단계
 * 늘린다. 이름 변경은 owner의 나중 선택이지 가입 조건이 아니다(ADR 0032 §8).
 */
export const DEFAULT_WORKSPACE_NAME = "내 워크스페이스";

/**
 * 받은 약관 판을 지금 판과 맞춘다. 수신 동의는 약관 동의와 함께 온 가입 요청에서만 읽는다 — 약관 없이 수신 동의만 남기면 회원이 아닌
 * 사람의 광고 동의가 된다.
 */
function signupConsentOf(
  command: AccountInitializationCommand | undefined,
): Effect.Effect<SignupConsentRecord | null, TermsVersionStale> {
  const terms = command?.termsConsent;
  if (terms === undefined) return Effect.succeed(null);
  if (terms.effectiveDate !== currentTermsEffectiveDate) return Effect.fail(new TermsVersionStale());
  return Effect.succeed({ termsEffectiveDate: terms.effectiveDate, marketingConsent: command?.marketingConsent ?? false });
}

export class InitializeCurrentAccount {
  constructor(private readonly repository: AccountRepository) {}

  /**
   * 만들어진(또는 이미 있던) principal을 돌려준다. 공개 응답으로의 직렬화는 presenter가 한다(ADR 0045 결정 1).
   *
   * 이미 있는 계정은 본문을 보지 않고 그대로 돌려준다. 다시 부르는 일은 복구 경로라, 옛 판을 들고 온 재호출이 409로 막히면 안 된다.
   * 동의 없는 새 계정은 아직 받는다 — 동의 칸이 없는 옛 `/setup`이 G2(#698)의 `/signup`으로 바뀌는 날 400으로 막는다.
   */
  execute(
    subject: string,
    command?: AccountInitializationCommand,
  ): Effect.Effect<ResolvedPrincipal, AccountDependencyUnavailable | TermsVersionStale> {
    return Effect.tryPromise({
      try: () => this.repository.findPrincipalBySubject(subject),
      catch: (cause) => new AccountDependencyUnavailable(cause),
    }).pipe(
      Effect.flatMap((existing) => existing !== null
        ? Effect.succeed(existing)
        : signupConsentOf(command).pipe(Effect.flatMap((consent) => Effect.tryPromise({
          try: () => this.repository.initializeAccount({ subject, workspaceName: DEFAULT_WORKSPACE_NAME, consent }),
          catch: (cause) => new AccountDependencyUnavailable(cause),
        })))),
    );
  }
}
