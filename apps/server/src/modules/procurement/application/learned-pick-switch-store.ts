/**
 * @module 책임: 학습 맞춤 스위치(워크스페이스, 업체)를 호출자의 transaction 안에서 읽고 켜고 끄는 port와 record를 정의한다(ADR 0076 결정 7).
 *
 * 모든 메서드가 transaction handle을 받는다. 켤 때의 등록 연결 대조와 스위치 쓰기, 읽을 때의 스위치와 등록 연결 대조가 서로 다른
 * 시점을 보면 끊긴 업체에 값을 내거나 방금 바뀐 등록으로 거절할 수 있다.
 */
import type { Temporal } from "@eatbid/domain";

import type { TransactionHandle } from "../../../platform/database/unit-of-work";

export interface LearnedPickSwitchRecord {
  readonly workspaceId: bigint;
  readonly supplierPartyId: bigint;
  readonly enabledAt: Temporal.Instant;
  readonly enabledByPrincipalId: bigint;
}

/** 운영자 목록 한 줄이다. 업체 이름과 번호는 관측일 뿐 정체성은 `supplierPartyId`다(AGENTS 2). */
export interface LearnedPickSwitchListRecord extends LearnedPickSwitchRecord {
  readonly workspaceName: string;
  readonly supplierLabel: string | null;
  readonly businessNumber: string | null;
}

export interface LearnedPickSwitchStore {
  /** 워크스페이스에 지금 켜진 줄이다. 워크스페이스마다 많아야 하나다(부분 unique). */
  findEnabled(transaction: TransactionHandle, workspaceId: bigint): Promise<LearnedPickSwitchRecord | null>;
  /** 지금 켜진 줄 전부다. 켠 시각이 늦은 것부터다. */
  listEnabled(transaction: TransactionHandle, limit: number): Promise<readonly LearnedPickSwitchListRecord[]>;
  /** 워크스페이스 이름이다. 없는 워크스페이스면 null이다. */
  findWorkspaceName(transaction: TransactionHandle, workspaceId: bigint): Promise<string | null>;
  /** 새 줄을 켠다. 같은 워크스페이스에 켜진 줄이 없다는 것은 호출자가 같은 transaction에서 확인했다. */
  enable(transaction: TransactionHandle, input: {
    readonly workspaceId: bigint;
    readonly supplierPartyId: bigint;
    readonly actorPrincipalId: bigint;
    readonly at: Temporal.Instant;
  }): Promise<void>;
  /** 켜진 줄을 끈다. 줄을 지우지 않고 끈 사람과 시각을 남긴다. 켜진 줄이 없으면 false다. */
  disable(transaction: TransactionHandle, input: {
    readonly workspaceId: bigint;
    readonly actorPrincipalId: bigint;
    readonly at: Temporal.Instant;
  }): Promise<boolean>;
}
