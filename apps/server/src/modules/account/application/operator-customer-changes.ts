/**
 * @module 책임: 운영자가 고객 한 명의 계정 쪽 변경 기록(사업장 등록·빼기, 넣을 지역 변경, 새 고객에서 빼기)을 읽고 `새 고객에서 빼기`를 누르는
 * use case와 그 port를 소유한다(ADR 0094 결정 1·4, admin-area §5).
 *
 * 왜 이용권 기록과 따로인가: 이용권 줄과 그 기록은 이용권 조회(`getOperatorAccountPass`)가 소유한다. 같은 줄을 두 응답이 따로 만들지 않고,
 * 화면이 두 응답을 시각순으로 합친다(결정 4 — 범용 감사 표 없이 각 표에서 읽어 모음).
 */
import type { Clock, Temporal } from "@eatbid/domain";
import { Effect } from "effect";

import { AccountDependencyUnavailable } from "./account-repository";
import { OperatorCustomerNotFound } from "./browse-operator-customers";

/** 사업장을 뺀 사람이다. 그 계정 구성원이면 고객, 아니면 운영자다. 처리자 열이 생기기 전에 뺀 줄은 모른다. */
export type OperatorBusinessRevokerRecord = "customer" | "operator" | "unknown";

export type OperatorCustomerChangeRecord =
  | {
    readonly kind: "business-registered";
    readonly occurredAt: Temporal.Instant;
    readonly registeredBusinessId: bigint;
    readonly businessNumber: string;
  }
  | {
    readonly kind: "business-revoked";
    readonly occurredAt: Temporal.Instant;
    readonly registeredBusinessId: bigint;
    readonly businessNumber: string;
    readonly revoker: OperatorBusinessRevokerRecord;
  }
  | {
    readonly kind: "area-changed";
    readonly occurredAt: Temporal.Instant;
    readonly registeredBusinessId: bigint;
    readonly businessNumber: string;
    readonly addedCodeValueIds: readonly bigint[];
    readonly removedCodeValueIds: readonly bigint[];
  }
  | { readonly kind: "new-customer-dismissed"; readonly occurredAt: Temporal.Instant };

/** 새 고객 판정의 지금 값이다. 빼기를 눌렀어도 이용권을 받았으면 더는 새 고객이 아니므로 `none`이다. */
export type OperatorNewCustomerRecord =
  | { readonly state: "new" }
  | { readonly state: "dismissed"; readonly dismissedAt: Temporal.Instant }
  | { readonly state: "none" };

export interface OperatorCustomerChangesRow {
  readonly newCustomer: OperatorNewCustomerRecord;
  // 최근 순이다.
  readonly changes: readonly OperatorCustomerChangeRecord[];
}

export type DismissNewCustomerResult = "dismissed" | "not-new" | "not-found";

export interface OperatorCustomerChangeStore {
  /** 고객이 없으면 null이다. */
  find(workspaceId: bigint, limit: number): Promise<OperatorCustomerChangesRow | null>;
  /**
   * 새 고객이면 빼기 열과 `customer_dismissed` 사건을 한 거래로 남긴다. 이미 뺐으면 그대로 `dismissed`다(두 번 눌러도 한 번).
   * 새 고객이 아니면(이용권 이력이 있거나 사업장을 등록한 적이 없음) `not-new`다.
   */
  dismiss(workspaceId: bigint, actorPrincipalId: bigint): Promise<DismissNewCustomerResult>;
}

export interface OperatorCustomerChangesView extends OperatorCustomerChangesRow {
  readonly asOf: Temporal.Instant;
}

/** 새 고객이 아닌 고객을 새 고객에서 빼려 했다. 화면이 낡았을 때(그 사이 이용권 발급) 생긴다. */
export class OperatorCustomerNotNew extends Error {
  readonly code = "NOT_NEW_CUSTOMER" as const;

  constructor() {
    super("Operator customer is not a new customer");
    this.name = "OperatorCustomerNotNew";
  }
}

// 고객 한 명의 계정 쪽 기록은 사업장 수에 비례해 작다. 그래도 응답 크기를 열어 두지 않는다.
export const maxOperatorCustomerChanges = 200;

export class OperatorCustomerChanges {
  constructor(
    private readonly store: OperatorCustomerChangeStore,
    private readonly clock: Clock,
  ) {}

  read(workspaceId: bigint): Effect.Effect<OperatorCustomerChangesView, AccountDependencyUnavailable | OperatorCustomerNotFound> {
    const asOf = this.clock.now();
    return Effect.tryPromise({
      try: () => this.store.find(workspaceId, maxOperatorCustomerChanges),
      catch: (cause) => new AccountDependencyUnavailable(cause),
    }).pipe(Effect.flatMap((row) => row === null
      ? Effect.fail(new OperatorCustomerNotFound())
      : Effect.succeed({ ...row, asOf })));
  }

  /** 뺀 뒤의 기록을 다시 읽어 돌려준다. 화면이 `확인함 · 날짜`와 변경 이력 줄을 한 응답으로 그린다. */
  dismiss(input: { readonly workspaceId: bigint; readonly actorPrincipalId: bigint }): Effect.Effect<
    OperatorCustomerChangesView,
    AccountDependencyUnavailable | OperatorCustomerNotFound | OperatorCustomerNotNew
  > {
    return Effect.tryPromise({
      try: () => this.store.dismiss(input.workspaceId, input.actorPrincipalId),
      catch: (cause) => new AccountDependencyUnavailable(cause),
    }).pipe(Effect.flatMap((result): Effect.Effect<
      OperatorCustomerChangesView,
      AccountDependencyUnavailable | OperatorCustomerNotFound | OperatorCustomerNotNew
    > => {
      if (result === "not-found") return Effect.fail(new OperatorCustomerNotFound());
      if (result === "not-new") return Effect.fail(new OperatorCustomerNotNew());
      return this.read(input.workspaceId);
    }));
  }
}
