/**
 * @module 책임: 운영자 확인 대상(`app.value_check_target`)을 호출자의 transaction 안에서 읽고 넣고 빼는 port와 record를 정의한다(ADR 0090 결정 8).
 *
 * 계산 상태는 확인 대상 줄이 아니라 mart의 build 원장에서 파생한 사실이다(dataplane은 `app`에 쓰지 않는다). 그래서 목록 record는 상태를
 * 정하는 데 쓰는 build 사실을 그대로 싣고, 판정은 use case가 한다.
 */
import type { Temporal } from "@eatbid/domain";

import type { TransactionHandle } from "../../../platform/database/unit-of-work";

/** 재생할 끝난 달 수다. 기본은 지난 1년이고 영업 상담에서 2·3년을 고를 수 있다(#1041). DB check와 같은 목록이다. */
export type ValueCheckPeriodMonths = 12 | 24 | 36;

/** 그 확인 대상을 마지막으로 계산하려던 성적 build의 사실이다. 한 번도 집지 않았으면 없다. */
export interface ValueCheckRunRecord {
  readonly status: "building" | "verified" | "active" | "superseded" | "failed";
  readonly startedAt: Temporal.Instant;
  readonly activatedAt: Temporal.Instant | null;
  readonly failureCategory: string | null;
}

export interface ValueCheckTargetRecord {
  readonly valueCheckTargetId: bigint;
  readonly supplierPartyId: bigint;
  readonly reason: string;
  readonly addedAt: Temporal.Instant;
  readonly addedByPrincipalId: bigint;
  /** 업체 이름과 관측 번호는 사람이 알아보는 관측일 뿐이다. 정체성은 `supplierPartyId`다(AGENTS 2). */
  readonly supplierLabel: string | null;
  readonly businessNumber: string | null;
  readonly lastRun: ValueCheckRunRecord | null;
  /** 지금 활성 성적 build에 이 확인 대상의 기간을 담은 줄이 있는가. 짧은 기간 줄만 있으면(긴 기간을 새로 고름) 아직 없다. */
  readonly inActiveScore: boolean;
}

export interface ValueCheckStore {
  /** 확인 중인(빼지 않은) 줄 전부다. 넣은 시각이 늦은 것부터다. */
  listActive(transaction: TransactionHandle, limit: number): Promise<readonly ValueCheckTargetRecord[]>;
  /** 업체 하나의 확인 중인 줄 번호다. 업체마다 많아야 하나다(부분 unique). */
  findActiveByParty(transaction: TransactionHandle, supplierPartyId: bigint): Promise<bigint | null>;
  /** 새 줄을 넣는다. 같은 업체의 확인 중인 줄이 없다는 것은 호출자가 같은 transaction에서 확인했다. */
  add(transaction: TransactionHandle, input: {
    readonly businessNumber: string;
    readonly supplierPartyId: bigint;
    readonly reason: string;
    /**
     * 재생할 끝난 달 수(12·24·36)다(#1041). 없으면 같은 업체의 마지막 줄 기간을 잇고, 그런 줄도 없으면 1년이다 — '다시 계산하기'(빼고 다시
     * 넣기)가 운영자가 골라 둔 긴 기간을 1년으로 줄이지 않게 한다.
     */
    readonly periodMonths: ValueCheckPeriodMonths | null;
    readonly actorPrincipalId: bigint;
    readonly at: Temporal.Instant;
  }): Promise<bigint>;
  /** 확인 중인 줄을 뺀다. 줄을 지우지 않고 뺀 사람과 시각을 남긴다. 그런 줄이 없으면 false다. */
  remove(transaction: TransactionHandle, input: {
    readonly valueCheckTargetId: bigint;
    readonly actorPrincipalId: bigint;
    readonly at: Temporal.Instant;
  }): Promise<boolean>;
}
