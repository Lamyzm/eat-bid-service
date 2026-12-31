/** @module 책임: 운영자 계정 자리 use case가 쓰는 저장소 port와 자리, 바꾼 기록의 내부 record를 소유한다(ADR 0152 결정 2). */
import type { AuctionItemAtom } from "@eatbid/contracts";
import type { Temporal } from "@eatbid/domain";

import type { TransactionHandle } from "../../../../platform/database/unit-of-work";
import type { CodeReferenceRecord } from "../../../procurement/application/auction-reader";

export interface AccountSeatRecord {
  readonly accountSeatId: bigint;
  readonly workspaceId: bigint;
  readonly area: CodeReferenceRecord;
  readonly item: AuctionItemAtom;
  readonly addedAt: Temporal.Instant;
  readonly addedByPrincipalId: bigint;
}

export interface AccountSeatChangeRecord {
  readonly kind: "added" | "removed";
  readonly area: CodeReferenceRecord;
  readonly item: AuctionItemAtom;
  readonly changedAt: Temporal.Instant;
  readonly actorPrincipalId: bigint;
}

export interface AccountSeatStore {
  workspaceExists(transaction: TransactionHandle, workspaceId: bigint): Promise<boolean>;
  /** 계정 행을 `FOR UPDATE`로 잠근다. 같은 계정의 자리를 두 운영자가 함께 바꾸면 한 명씩 차례로 쓴다. 계정이 없으면 false다. */
  lockWorkspace(transaction: TransactionHandle, workspaceId: bigint): Promise<boolean>;
  /** 모든 계정이 지금 든 자리다. 지역 코드, 품목, 넣은 차례 순이다. 고를 수 있는 지역과 품목의 짝이 끝이라 계정마다 나눠 읽지 않는다. */
  current(transaction: TransactionHandle): Promise<readonly AccountSeatRecord[]>;
  /** 계정 하나의 자리를 넣고 뺀 일이다. 새것부터 `limit`줄이다. */
  changes(transaction: TransactionHandle, workspaceId: bigint, limit: number): Promise<readonly AccountSeatChangeRecord[]>;
  /** 지역과 품목의 모든 짝에 넣는다. 이미 든 자리는 건너뛴다. */
  add(transaction: TransactionHandle, input: {
    readonly workspaceId: bigint;
    readonly areaCodeValueIds: readonly bigint[];
    readonly items: readonly AuctionItemAtom[];
    readonly actorPrincipalId: bigint;
    readonly at: Temporal.Instant;
  }): Promise<void>;
  /** 그 계정의 자리가 아니면 false다. 이미 뺀 자리는 처음 뺀 기록을 그대로 두고 true다. */
  remove(transaction: TransactionHandle, input: {
    readonly workspaceId: bigint;
    readonly accountSeatId: bigint;
    readonly actorPrincipalId: bigint;
    readonly at: Temporal.Instant;
  }): Promise<boolean>;
}
