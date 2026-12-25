/** @module 책임: 지역별 받을 수 use case가 쓰는 저장소 port와 지역·기록의 내부 record를 소유한다(ADR 0146 결정 6). */
import type { Temporal } from "@eatbid/domain";

import type { TransactionHandle } from "../../../../platform/database/unit-of-work";
import type { EligibilityAreaRecord } from "../../application/area-analysis-reader";

/** 운영자가 수를 정한 지역 하나의 지금 값이다. */
export interface AreaCapacityRecord {
  readonly area: EligibilityAreaRecord;
  readonly capacity: number;
}

export interface AreaCapacityChangeRecord {
  readonly area: EligibilityAreaRecord;
  readonly capacity: number;
  /** null이면 그때까지 정한 적이 없어 기본값을 쓰던 지역이다. */
  readonly previousCapacity: number | null;
  readonly changedAt: Temporal.Instant;
  readonly actorPrincipalId: bigint;
}

export interface AreaCapacityStore {
  /** 운영자가 정한 지역만 코드 순으로 준다. */
  decided(transaction: TransactionHandle): Promise<readonly AreaCapacityRecord[]>;
  /** 새것부터 `limit`줄이다. */
  changes(transaction: TransactionHandle, limit: number): Promise<readonly AreaCapacityChangeRecord[]>;
  /**
   * 그 지역의 받을 수를 바꾸는 다른 요청을 이 transaction이 끝날 때까지 기다리게 한다. 고객 사업장의 자리를 세는 지역(ADR 0146 결정 7)이 아니면 false이고
   * 아무것도 잠그지 않는다.
   */
  lockArea(transaction: TransactionHandle, codeValueId: bigint): Promise<boolean>;
  /** 정한 적이 없으면 null이다. */
  decidedCapacity(transaction: TransactionHandle, codeValueId: bigint): Promise<number | null>;
  append(transaction: TransactionHandle, input: {
    readonly codeValueId: bigint;
    readonly capacity: number;
    readonly actorPrincipalId: bigint;
    readonly at: Temporal.Instant;
  }): Promise<void>;
}
