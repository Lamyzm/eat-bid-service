/**
 * @module 책임: 운영자가 고객 한 명의 사업장 하나를 그 계정에서 빼는 use case를 소유한다(#473).
 *
 * 같은 사업자번호가 여러 계정에 있어도 값을 막지 않고 운영자가 보고 조치하기로 했다(사용자 결정 2026-12-09). 조치 하나가 "그 계정에서
 * 사업장 빼기"다. 고객이 스스로 빼는 길(`RevokeMyBusiness`)과 같은 저장 규칙(행을 지우지 않고 회수 시각을 남김)을 쓰되, owner 확인
 * 대신 운영자 guard가 권한을 맡는다.
 */
import { Effect } from "effect";

import { AccountDependencyUnavailable, type AccountRepository } from "./account-repository";
import { OperatorCustomerNotFound, type BrowseOperatorCustomers, type OperatorCustomerView } from "./browse-operator-customers";

export class RevokeOperatorCustomerBusiness {
  constructor(
    private readonly repository: Pick<AccountRepository, "revokeBusiness">,
    private readonly browse: Pick<BrowseOperatorCustomers, "get">,
  ) {}

  /**
   * 그 고객의 사업장이 아니거나 이미 뺐으면 404다 — 다른 고객의 등록 번호를 경로에 넣어 엉뚱한 계정을 바꾸지 않는다. 뺀 뒤의 고객을 다시
   * 읽어 돌려준다(화면이 같은 번호 표지가 풀린 것을 바로 그린다).
   */
  execute(input: {
    readonly workspaceId: bigint;
    readonly registeredBusinessId: bigint;
    readonly actorPrincipalId: bigint;
  }): Effect.Effect<OperatorCustomerView, AccountDependencyUnavailable | OperatorCustomerNotFound> {
    return Effect.tryPromise({
      try: () => this.repository.revokeBusiness(input),
      catch: (cause) => new AccountDependencyUnavailable(cause),
    }).pipe(
      Effect.flatMap((result) => result.kind === "revoked" ? this.browse.get(input.workspaceId) : Effect.fail(new OperatorCustomerNotFound())),
    );
  }
}
