/**
 * @module 책임: 계정의 학습 지정(`app.learned_pick_designation`)을 호출자의 transaction 안에서 읽고 바꾸고 닫는 port와 record를 정의한다(ADR 0089 결정 4).
 *
 * 모든 메서드가 transaction handle을 받는다. 지정 업체가 그 계정의 값을 받는 사업장인지 확인하는 일과 쓰기가 서로 다른 시점을 보면
 * 다른 계정에 넘어간 업체를 학습 업체로 정할 수 있다.
 */
import type { Temporal } from "@eatbid/domain";

import type { TransactionHandle } from "../../../platform/database/unit-of-work";

export type LearnedPickDesignationCause = "operator" | "switch-migration" | "link-cancelled";

export interface LearnedPickDesignationRecord {
  readonly learnedPickDesignationId: bigint;
  readonly workspaceId: bigint;
  readonly supplierPartyId: bigint;
  readonly designatedAt: Temporal.Instant;
  readonly designatedByPrincipalId: bigint;
  readonly cause: LearnedPickDesignationCause;
}

export interface LearnedPickDesignationStore {
  /** 계정이 있는가. 없는 계정에 지정을 쓰려 하면 거절 사유가 아니라 404라서, 쓰기와 같은 transaction에서 먼저 본다. */
  workspaceExists(transaction: TransactionHandle, workspaceId: bigint): Promise<boolean>;
  /** 계정의 지금 지정이다. 계정마다 많아야 하나다(부분 unique). */
  findCurrent(transaction: TransactionHandle, workspaceId: bigint): Promise<LearnedPickDesignationRecord | null>;
  /** 지금 지정을 닫고 새 지정을 쓴다. 닫는 시각은 새 지정 시각과 같다. */
  designate(transaction: TransactionHandle, input: {
    readonly workspaceId: bigint;
    readonly supplierPartyId: bigint;
    readonly cause: LearnedPickDesignationCause;
    readonly actorPrincipalId: bigint;
    readonly at: Temporal.Instant;
  }): Promise<LearnedPickDesignationRecord>;
  /** 연결 계정 결정 때문에 지정 업체를 잃은 지금 지정을 닫고 그 결정을 남긴다. 지금 지정이 없으면 아무것도 하지 않는다. */
  endByLink(transaction: TransactionHandle, input: {
    readonly workspaceId: bigint;
    readonly businessNumberLinkId: bigint;
    readonly actorPrincipalId: bigint;
    readonly at: Temporal.Instant;
  }): Promise<void>;
  /** 이 연결 계정 결정이 닫은 지정들이다. 결정을 무를 때 되살릴 대상이다. */
  listEndedByLink(transaction: TransactionHandle, businessNumberLinkId: bigint): Promise<readonly LearnedPickDesignationRecord[]>;
}
