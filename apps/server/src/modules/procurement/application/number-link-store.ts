/**
 * @module 책임: 사업자번호의 계정별 등록과 연결 계정 결정(`app.business_number_link`)을 호출자의 transaction 안에서 읽고 쓰는 port와 record를 정의한다(ADR 0089 결정 3).
 *
 * 번호 단위의 잠금(`lockNumber`)을 port에 두는 이유: 같은 번호에 두 운영자가 동시에 연결을 정하면 둘 다 "결정 없음"을 보고 줄을 둘
 * 쓴다. 번호마다 결정이 여러 줄 쌓이는 표라 unique로는 막을 수 없다.
 */
import type { Temporal } from "@eatbid/domain";

import type { TransactionHandle } from "../../../platform/database/unit-of-work";
import type { NumberRegistration } from "../domain/number-holding";

export interface NumberRegistrationRecord extends NumberRegistration {
  readonly businessNumber: string;
  readonly workspaceName: string;
  readonly registeredAt: Temporal.Instant;
}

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

/** 계정의 등록 하나가 그 번호에서 서 있는 자리다. `holderWorkspaceId`는 `numberHolder`와 같은 규칙으로 SQL이 낸다. */
export interface NumberStandingRecord {
  readonly registeredBusinessId: bigint;
  readonly businessNumber: string;
  readonly decidedWorkspaceId: bigint | null;
  readonly registrations: readonly NumberRegistration[];
}

export interface NumberLinkStore {
  /** 이 transaction이 끝날 때까지 같은 번호의 연결 결정 쓰기를 줄 세운다. */
  lockNumber(transaction: TransactionHandle, businessNumber: string): Promise<void>;
  /** 활성 등록 하나다. 없거나 물린 등록이면 null이다. */
  findRegistration(transaction: TransactionHandle, registeredBusinessId: bigint): Promise<NumberRegistrationRecord | null>;
  /** 번호의 활성 등록 전부다. 등록 시각, 같으면 등록 번호 순이다. */
  listRegistrations(transaction: TransactionHandle, businessNumber: string): Promise<readonly NumberRegistrationRecord[]>;
  /** 계정의 활성 등록마다 그 번호의 등록 전부와 지금 결정이다. 등록 순서대로다. */
  listStandings(transaction: TransactionHandle, workspaceId: bigint): Promise<readonly NumberStandingRecord[]>;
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

export interface FirmDescriber {
  /** 업체마다 관측 이름·번호다. 없는 업체도 번호만 채운 줄로 돌려준다 — 결과 상자가 업체를 빼먹지 않게. */
  describe(transaction: TransactionHandle, supplierPartyIds: readonly bigint[]): Promise<ReadonlyMap<bigint, FirmDescription>>;
}
