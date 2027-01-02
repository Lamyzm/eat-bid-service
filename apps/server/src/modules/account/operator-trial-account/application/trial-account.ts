/** @module 책임: 운영자가 체험 계정을 찾고 그 계정에 사업자번호를 넣는 use case와 체험 계정을 읽는 port를 소유한다(ADR 0159 결정 7). */
import { Effect } from "effect";

import type { TransactionHandle, UnitOfWork } from "../../../../platform/database/unit-of-work";
import { AccountDependencyUnavailable, type AccountRepository, type RegisterBusinessResult } from "../../application/account-repository";

export interface TrialAccountReader {
  /** 체험 계정의 번호다. 만들지 않았으면 null이다. */
  find(transaction: TransactionHandle): Promise<bigint | null>;
}

export class NotTrialAccount extends Error {
  readonly code = "NOT_FOUND" as const;

  constructor() {
    super("Workspace is not the trial account");
    this.name = "NotTrialAccount";
  }
}

export class TrialAccount {
  constructor(
    private readonly snapshot: UnitOfWork,
    private readonly reader: TrialAccountReader,
    private readonly repository: Pick<AccountRepository, "registerBusiness">,
  ) {}

  find(): Effect.Effect<bigint | null, AccountDependencyUnavailable> {
    return Effect.tryPromise({
      try: () => this.snapshot.run((transaction) => this.reader.find(transaction)),
      catch: (cause) => new AccountDependencyUnavailable(cause),
    });
  }

  /**
   * 고객의 번호는 고객이 직접 넣는다. 운영자가 경로의 계정 번호를 잘못 넣어 고객 계정에 사업장이 생기지 않도록, 체험 계정이 아니면 쓰지 않는다. 계정의
   * 종류는 만든 뒤 바뀌지 않으므로 쓰기 전에 읽은 답으로 충분하다. 저장 규칙은 고객이 직접 등록할 때와 같다.
   */
  addBusiness(input: {
    readonly workspaceId: bigint;
    readonly businessNumber: string;
    readonly actorPrincipalId: bigint;
  }): Effect.Effect<RegisterBusinessResult["kind"], AccountDependencyUnavailable | NotTrialAccount> {
    return this.find().pipe(
      Effect.flatMap((trialId) => trialId === input.workspaceId ? Effect.void : Effect.fail(new NotTrialAccount())),
      Effect.flatMap(() => Effect.tryPromise({
        try: () => this.repository.registerBusiness({
          workspaceId: input.workspaceId,
          principalId: input.actorPrincipalId,
          businessNumber: input.businessNumber,
        }),
        catch: (cause) => new AccountDependencyUnavailable(cause),
      })),
      Effect.map((result) => result.kind),
    );
  }
}
