/**
 * @module 책임: 운영자 이용권 use case가 쓰는 저장소 port와 내부 record·실패 타입을 소유한다(ADR 0089 결정 2).
 */
import type { Temporal } from "@eatbid/domain";

export type AccountPassGrantReasonRecord = "payment" | "pilot" | "free" | "correction";
export type AccountPassTerminationReasonRecord = "refund" | "correction" | "other";
export type AccountPassEventKindRecord = "migrated" | "granted" | "extended" | "canceled" | "terminated";

export interface StoredAccountPass {
  readonly accountPassId: bigint;
  readonly startsAt: Temporal.Instant;
  readonly endsAt: Temporal.Instant;
  readonly reason: AccountPassGrantReasonRecord;
  readonly payerName: string | null;
  readonly memo: string | null;
  readonly requestId: string | null;
  readonly createdAt: Temporal.Instant;
  // 비어 있으면 이용권 옮기기(ADR 0089 결정 8)가 만든 줄이다.
  readonly createdByPrincipalId: bigint | null;
  readonly canceledAt: Temporal.Instant | null;
}

export interface AccountPassEventRecord {
  readonly kind: AccountPassEventKindRecord;
  readonly accountPassId: bigint;
  readonly occurredAt: Temporal.Instant;
  readonly actorPrincipalId: bigint | null;
  readonly reason: AccountPassGrantReasonRecord | AccountPassTerminationReasonRecord | null;
  readonly payerName: string | null;
  readonly memo: string | null;
  readonly previousEndsAt: Temporal.Instant | null;
  readonly nextEndsAt: Temporal.Instant | null;
}

/** 계정 하나의 이용권 줄(취소한 줄 포함, 시작이 이른 것부터)과 기록(새것부터)이다. */
export interface AccountPassHistory {
  readonly workspaceId: bigint;
  readonly passes: readonly StoredAccountPass[];
  readonly events: readonly AccountPassEventRecord[];
}

export interface AccountPassActor {
  readonly principalId: bigint;
  readonly at: Temporal.Instant;
}

/**
 * 잠근 계정 하나의 쓰기 창구다. 읽은 `history`는 잠근 뒤의 값이라, use case가 그 위에서 내린 판단과 쓰기 사이에 다른 운영자가 끼어들지 못한다.
 */
export interface LockedAccountPasses {
  readonly history: AccountPassHistory;
  insert(input: {
    readonly kind: "granted" | "extended";
    readonly startsAt: Temporal.Instant;
    readonly endsAt: Temporal.Instant;
    readonly reason: AccountPassGrantReasonRecord;
    readonly payerName: string | null;
    readonly memo: string | null;
    readonly requestId: string | null;
    readonly actor: AccountPassActor;
  }): Promise<void>;
  cancel(input: { readonly accountPassId: bigint; readonly actor: AccountPassActor }): Promise<void>;
  /** 줄마다 끝을 고치고 줄마다 해지 기록을 남긴다. */
  terminate(input: {
    readonly changes: readonly { readonly accountPassId: bigint; readonly previousEndsAt: Temporal.Instant; readonly nextEndsAt: Temporal.Instant }[];
    readonly reason: AccountPassTerminationReasonRecord;
    readonly memo: string | null;
    readonly actor: AccountPassActor;
  }): Promise<void>;
}

/**
 * 쓰기는 계정 행을 `FOR UPDATE`로 잠근 한 transaction 안에서 한다. 일괄 연장도 계정 여럿을 번호 순으로 잠근 한 transaction이다 — 순서를
 * 고정해야 두 운영자의 일괄 연장이 서로를 기다리며 멈추지 않는다. 겹침 금지 exclusion 제약은 잠금이 빠졌을 때의 마지막 방어선이다.
 */
export interface AccountPassStore {
  /** 계정이 없으면 `null`이다. */
  read(workspaceId: bigint): Promise<AccountPassHistory | null>;
  /** 없는 계정은 map에 빠진다. `work`가 던지면 모든 쓰기가 되돌려진다. */
  change<A>(
    workspaceIds: readonly bigint[],
    work: (locked: ReadonlyMap<bigint, LockedAccountPasses>) => Promise<A>,
  ): Promise<A>;
}

/**
 * 값을 줄지 정하는 판정의 읽기 창구다(ADR 0089 결정 1). 운영자 쓰기 port와 나눈 이유는 값 경로가 잠금·기록 쓰기에 닿을 이유가 없어서다.
 */
export interface AccountPassReader {
  /** 그 시각을 품는 취소되지 않은 이용권 줄이 있는가. 해지로 비운 줄(시작 = 끝)은 아무 시각도 품지 않는다. */
  holdsActivePass(input: { readonly workspaceId: bigint; readonly at: Temporal.Instant }): Promise<boolean>;
}

/**
 * 같은 사업자번호를 먼저 등록한 계정이 있는데 연결 계정이 아직 정해지지 않은 계정이다(ADR 0089 결정 3). 이런 계정에는 연결 계정을
 * 정하기 전까지 이용권을 주거나 늘리지 않는다 — 주면 그 번호의 값이 어느 계정 것인지 정하지 않은 채 두 계정이 값을 기대한다.
 * 판정 규칙은 procurement의 `awaitsNumberLink`가 소유하고, 이 port는 그 결과만 넘긴다.
 */
export interface NumberLinkWait {
  awaitingWorkspaces(workspaceIds: readonly bigint[]): Promise<ReadonlySet<bigint>>;
}

export class AccountPassUnavailable extends Error {
  readonly code = "DEPENDENCY_UNAVAILABLE" as const;

  constructor(cause: unknown) {
    super("Account pass store is unavailable", { cause });
    this.name = "AccountPassUnavailable";
  }
}

export class AccountPassWorkspaceNotFound extends Error {
  readonly code = "NOT_FOUND" as const;

  constructor() {
    super("Account pass workspace not found");
    this.name = "AccountPassWorkspaceNotFound";
  }
}
