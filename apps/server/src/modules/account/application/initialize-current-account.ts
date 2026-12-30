/**
 * @module 책임: provider 세션 하나를 app의 principal·identity·개인 워크스페이스로 멱등하게 만들고, 새로 만들 때 가입 정보가 필요한지와
 * 동의한 약관이 지금 약관인지를 판정한다.
 *
 * 이 use case가 존재하는 이유는 provider hook이 원자 경계를 주지 못하기 때문이다. pinned Better Auth
 * 1.7.2의 `queueAfterTransactionHook`은 provider transaction이 commit된 뒤 hook을 실행한다. hook에서
 * principal을 만들면 hook 실패가 "계정은 있는데 app 관계가 없는" 상태로 굳고, 그 사용자는 이미 존재하는
 * user라 재로그인해도 hook이 다시 돌지 않아 스스로 복구할 수 없다. 명시적 command는 몇 번을 불러도
 * 같은 결과이고 그 자체가 복구 경로다(ADR 0032 §2).
 */
import { currentTermsEffectiveDate } from "@eatbid/contracts";
import { Effect } from "effect";
import type { ResolvedPrincipal } from "../../../platform/auth/principal-reader";
import { AccountDependencyUnavailable, type AccountRepository, type SignupDetails } from "./account-repository";

/**
 * 혼자 쓰는 사용자에게 조직 이름을 먼저 묻지 않는다. 그 화면은 아무 정보도 얻지 못하면서 가입을 한 단계
 * 늘린다. 이름 변경은 owner의 나중 선택이지 가입 조건이 아니다(ADR 0032 §8).
 */
export const DEFAULT_WORKSPACE_NAME = "내 워크스페이스";

export type SignupDetailsPolicy = "optional" | "required";

/**
 * 가입 정보 없이 새 계정을 만들 수 있는지를 정하는 유일한 자리다. 지금은 본문 없이 부르는 옛 화면을 받느라 `optional`이다. 네 가지를 받는
 * 가입 화면(#698)이 나가는 변경에서 `required`로 바꾼다(ADR 0144 결정 5).
 */
export const signupDetailsPolicy: SignupDetailsPolicy = "optional";

/** 가입 정보 없이 새 계정을 만들려고 했다. 이미 있는 계정에는 나지 않는다. */
export class SignupDetailsRequired extends Error {
  readonly code = "VALIDATION_ERROR" as const;

  constructor() {
    super("Signup details are required to create an account");
    this.name = "SignupDetailsRequired";
  }
}

/** 사용자가 읽고 동의한 약관이 지금 시행 중인 약관이 아니다. 받아 적으면 읽지 않은 약관에 동의한 기록이 되므로 다시 읽게 한다. */
export class ConsentedTermsStale extends Error {
  readonly code = "CONFLICT" as const;

  constructor() {
    super("Consented terms are not the ones currently in effect");
    this.name = "ConsentedTermsStale";
  }
}

export type InitializeAccountFailure = AccountDependencyUnavailable | ConsentedTermsStale | SignupDetailsRequired;

function attempt<A>(work: () => Promise<A>): Effect.Effect<A, AccountDependencyUnavailable> {
  return Effect.tryPromise({ try: work, catch: (cause) => new AccountDependencyUnavailable(cause) });
}

export class InitializeCurrentAccount {
  constructor(
    private readonly repository: AccountRepository,
    private readonly policy: SignupDetailsPolicy = signupDetailsPolicy,
  ) {}

  /**
   * 만들어진(또는 이미 있던) principal을 돌려준다. 공개 응답으로의 직렬화는 presenter가 한다(ADR 0045 결정 1).
   *
   * 이미 있는 계정은 가입 정보를 보지 않고 그대로 돌려준다. 다시 부르는 일이 복구 경로라, 정보가 없거나 옛 약관을 들고 왔다고 막으면 안 된다.
   */
  execute(subject: string, signup?: SignupDetails): Effect.Effect<ResolvedPrincipal, InitializeAccountFailure> {
    return attempt(() => this.repository.findPrincipalBySubject(subject)).pipe(
      Effect.flatMap((existing) => existing === null ? this.create(subject, signup) : Effect.succeed(existing)),
    );
  }

  private create(subject: string, signup: SignupDetails | undefined): Effect.Effect<ResolvedPrincipal, InitializeAccountFailure> {
    if (signup === undefined && this.policy === "required") return Effect.fail(new SignupDetailsRequired());
    if (signup !== undefined && signup.termsEffectiveDate !== currentTermsEffectiveDate) return Effect.fail(new ConsentedTermsStale());
    return attempt(() => this.repository.initializeAccount({
      subject,
      workspaceName: DEFAULT_WORKSPACE_NAME,
      ...(signup === undefined ? {} : { signup }),
    }));
  }
}
