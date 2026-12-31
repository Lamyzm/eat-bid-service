/**
 * @module 책임: 사업자번호의 연결 계정 결정(`app.business_number_link`)과 그 결정을 운영자에게 보일 때 붙이는 계정·업체 이름을 호출자의 transaction 안에서 읽고 쓰는 port와 record를 정의한다(ADR 0089 결정 3).
 *
 * 번호 단위의 잠금(`lockNumber`)을 port에 두는 이유: 같은 번호에 두 운영자가 동시에 연결을 정하면 둘 다 "결정 없음"을 보고 줄을 둘
 * 쓴다. 번호마다 결정이 여러 줄 쌓이는 표라 unique로는 막을 수 없다.
 */
import type { Temporal } from "@eatbid/domain";

import type { TransactionHandle } from "../../../platform/database/unit-of-work";

export type NumberLinkCause = "link" | "relink";

export interface NumberLinkDecisionRecord {
  readonly businessNumberLinkId: bigint;
  readonly businessNumber: string;
  readonly workspaceId: bigint;
  readonly decidedAt: Temporal.Instant;
  readonly decidedByPrincipalId: bigint;
  readonly cause: NumberLinkCause;
  readonly cancelledAt: Temporal.Instant | null;
}

export interface NumberLinkStore {
  /** 이 transaction이 끝날 때까지 같은 번호의 연결 결정 쓰기를 줄 세운다. */
  lockNumber(transaction: TransactionHandle, businessNumber: string): Promise<void>;
  /** 활성 등록 하나의 사업자번호다. 없거나 물린 등록이면 null이다. */
  findRegisteredNumber(transaction: TransactionHandle, registeredBusinessId: bigint): Promise<string | null>;
  /** 계정마다 이름이다. 없는 계정은 싣지 않는다. */
  workspaceNames(transaction: TransactionHandle, workspaceIds: readonly bigint[]): Promise<ReadonlyMap<bigint, string>>;
  /** 번호의 업체다. 서버 대조로 업체 하나에 이어지지 않으면 null이다. */
  findFirm(transaction: TransactionHandle, businessNumber: string): Promise<FirmDescription | null>;
  /** 번호의 가장 나중 결정이다. 취소된 줄도 포함한다(가장 나중 줄 규칙). */
  findLatestDecision(transaction: TransactionHandle, businessNumber: string): Promise<NumberLinkDecisionRecord | null>;
  /** 번호의 지금 결정이다. 취소되지 않은 가장 나중 줄이다. */
  findCurrentDecision(transaction: TransactionHandle, businessNumber: string): Promise<NumberLinkDecisionRecord | null>;
  findDecision(transaction: TransactionHandle, businessNumberLinkId: bigint): Promise<NumberLinkDecisionRecord | null>;
  insertDecision(transaction: TransactionHandle, input: {
    readonly businessNumber: string;
    readonly workspaceId: bigint;
    readonly cause: NumberLinkCause;
    readonly actorPrincipalId: bigint;
    readonly at: Temporal.Instant;
  }): Promise<NumberLinkDecisionRecord>;
  cancelDecision(transaction: TransactionHandle, input: {
    readonly businessNumberLinkId: bigint;
    readonly actorPrincipalId: bigint;
    readonly at: Temporal.Instant;
  }): Promise<void>;
}

/** 업체를 사람이 알아보는 관측(가장 최근 명단 이름·관측 사업자번호)이다. 정체성은 `supplierPartyId`다(AGENTS 2). */
export interface FirmDescription {
  readonly supplierPartyId: bigint;
  readonly supplierLabel: string | null;
  readonly businessNumber: string | null;
}
