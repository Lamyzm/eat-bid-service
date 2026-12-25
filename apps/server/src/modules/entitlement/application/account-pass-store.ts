/**
 * @module 책임: 운영자 이용권 use case가 쓰는 저장소 port와 내부 record·실패 타입을 소유한다(ADR 0089 결정 2).
 */
import type { Temporal } from "@eatbid/domain";

import type { BusinessSlotStanding } from "../shared/business-slots/domain/business-slots";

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
  /**
   * 지금 칸 수와 등록된 사업장 수다. 칸 수를 바꾸는 요청과 새 등록은 같은 계정 행을 기다리므로 이 거래에 끼어들지 못한다. 사업장을 지우는 요청은
   * 계정 행을 잠그지 않아 막지 않는다.
   */
  businessSlots(): Promise<BusinessSlotStanding>;
  /** 칸 수 한 줄을 이용권 줄과 같은 거래에 더한다. 만료일과 칸 수 가운데 하나만 남는 일이 없다(ADR 0146 결정 2). */
  setBusinessSlots(input: { readonly slots: number; readonly actor: AccountPassActor }): Promise<void>;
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
