/** @module 책임: 운영자 칸 수 use case가 쓰는 저장소 port와 바꾼 기록의 내부 record를 소유한다(ADR 0146 결정 3). */
import type { Temporal } from "@eatbid/domain";

import type { TransactionHandle } from "../../../../platform/database/unit-of-work";
import type { BusinessSlotStanding } from "../../shared/business-slots/domain/business-slots";

export interface BusinessSlotChangeRecord {
  readonly slots: number;
  /** null이면 그때까지 정한 적이 없었다. */
  readonly previousSlots: number | null;
  readonly changedAt: Temporal.Instant;
  readonly actorPrincipalId: bigint;
}

export interface BusinessSlotStore {
  workspaceExists(transaction: TransactionHandle, workspaceId: bigint): Promise<boolean>;
  /** 계정 행을 `FOR UPDATE`로 잠근다. 등록과 이용권 발급도 같은 행을 잠그므로 칸 수를 바꾸는 동안 기다린다. 계정이 없으면 false다. */
  lockWorkspace(transaction: TransactionHandle, workspaceId: bigint): Promise<boolean>;
  standing(transaction: TransactionHandle, workspaceId: bigint): Promise<BusinessSlotStanding>;
  /** 새것부터 `limit`줄이다. */
  changes(transaction: TransactionHandle, workspaceId: bigint, limit: number): Promise<readonly BusinessSlotChangeRecord[]>;
  append(transaction: TransactionHandle, input: {
    readonly workspaceId: bigint;
    readonly slots: number;
    readonly actorPrincipalId: bigint;
    readonly at: Temporal.Instant;
  }): Promise<void>;
}
