/**
 * @module 책임: 운영자마다 최근에 고른 업체(마지막으로 본 시각)를 읽고 남기는 port를 정의한다(#251).
 *
 * 남기기는 화면 장부·공고 배정과 다른 쓰기다. 넣을 값의 출처가 아니라 운영자 도구의 칩 순서일 뿐이라 같은 transaction에 묶지 않는다.
 */
import type { Temporal } from "@eatbid/domain";

import type { OperatorFirmRecord } from "./operator-firm-reader";

export interface OperatorRecentFirmRecord extends OperatorFirmRecord {
  readonly viewedAt: Temporal.Instant;
}

export interface OperatorRecentFirmStore {
  /** 늦게 본 것부터 `limit`개다. */
  list(principalId: bigint, limit: number): Promise<readonly OperatorRecentFirmRecord[]>;
  /**
   * (운영자, 업체) 한 줄의 시각을 `viewedAt`으로 바꾸고, 그 운영자의 줄이 `keep`개를 넘으면 오래된 줄을 지운다. 업체가 없으면
   * 아무것도 쓰지 않고 `firm-not-found`다 — 없는 번호가 칩으로 남으면 고를 때마다 빈 화면이 된다.
   */
  record(input: {
    readonly principalId: bigint;
    readonly supplierPartyId: bigint;
    readonly viewedAt: Temporal.Instant;
    readonly keep: number;
  }): Promise<"recorded" | "firm-not-found">;
}
