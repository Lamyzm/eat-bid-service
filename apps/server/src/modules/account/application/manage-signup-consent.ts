/**
 * @module 책임: 내 광고성 정보 수신 동의의 조회·교체와 첫 화면 한 번의 조회·기록 use case를 소유한다(PDR-0025 결정 4, 01장 §1.2, #1090).
 *
 * 둘 다 사람(principal) 한 명의 사실이라 워크스페이스 역할을 묻지 않는다. owner가 아닌 구성원도 자기 수신 동의와 첫 화면을 정한다.
 */
import { Effect } from "effect";
import type { Temporal } from "@eatbid/domain";

import type { ResolvedPrincipal } from "../../../platform/auth/principal-reader";
import { AccountDependencyUnavailable, type AccountRepository, type MarketingConsentRecord } from "./account-repository";

function attempt<A>(work: () => Promise<A>): Effect.Effect<A, AccountDependencyUnavailable> {
  return Effect.tryPromise({ try: work, catch: (cause) => new AccountDependencyUnavailable(cause) });
}

export class GetMyMarketingConsent {
  constructor(private readonly repository: AccountRepository) {}

  execute(principal: ResolvedPrincipal): Effect.Effect<MarketingConsentRecord, AccountDependencyUnavailable> {
    return attempt(() => this.repository.readMarketingConsent(principal.principalId));
  }
}

export class ReplaceMyMarketingConsent {
  constructor(private readonly repository: AccountRepository) {}

  execute(input: {
    readonly principal: ResolvedPrincipal;
    readonly granted: boolean;
  }): Effect.Effect<MarketingConsentRecord, AccountDependencyUnavailable> {
    return attempt(() => this.repository.recordMarketingConsent({
      principalId: input.principal.principalId,
      granted: input.granted,
    }));
  }
}

export class GetMyWelcome {
  constructor(private readonly repository: AccountRepository) {}

  execute(principal: ResolvedPrincipal): Effect.Effect<Temporal.Instant | null, AccountDependencyUnavailable> {
    return attempt(() => this.repository.readWelcomedAt(principal.principalId));
  }
}

export class MarkWelcomed {
  constructor(private readonly repository: AccountRepository) {}

  execute(principal: ResolvedPrincipal): Effect.Effect<void, AccountDependencyUnavailable> {
    return attempt(() => this.repository.markWelcomed(principal.principalId));
  }
}
