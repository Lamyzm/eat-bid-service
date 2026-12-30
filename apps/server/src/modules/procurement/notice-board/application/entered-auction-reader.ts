/** @module 책임: 개찰 전 넣은 공고가 읽는 사실 — 계정이 넣은 금액을 확인한 공고, 사업장마다 넣은 금액, 마지막 확인 시각 — 의 port와 record를 정의한다(#1334). */
import type { Money, Temporal } from "@eatbid/domain";

import type { TransactionHandle } from "../../../../platform/database/unit-of-work";

export interface EnteredAuctionRecord {
  readonly auctionAttemptId: bigint;
  /**
   * 넣은 금액을 확인한 사업장과 그 금액이다. 금액을 고쳐 다시 넣었으면 가장 나중 관측의 금액이다(장부와 같은 규칙). reader는 순서를 정하지 않고, use
   * case가 등록 순서로 세워 내보낸다.
   */
  readonly bids: readonly { readonly registeredBusinessId: bigint; readonly amount: Money }[];
  /** 최신 개정본의 기초금액이다. 관측하지 못했으면 null이다. */
  readonly baseAmount: Money | null;
  /** 넣은 금액이 있는 관측 가운데 가장 나중 시각이다. */
  readonly observedAt: Temporal.Instant;
}

export interface EnteredAuctionReader {
  /**
   * 계정의 사업장들이 `observedFrom`부터 넣은 금액을 확인한 공고 가운데 `asOf`에 개찰 예정 시각이 지나지 않은 것을 최근에 확인한 순으로 `limit`개까지 낸다.
   * 개찰 시각을 관측하지 못한 공고는 개찰했다고 볼 근거가 없어 남긴다. 소유 판정과 같은 스냅샷에서 부른다.
   */
  listBeforeOpening(snapshot: TransactionHandle, input: {
    readonly workspaceId: bigint;
    readonly registeredBusinessIds: readonly bigint[];
    readonly asOf: Temporal.Instant;
    readonly observedFrom: Temporal.Instant;
    readonly limit: number;
  }): Promise<readonly EnteredAuctionRecord[]>;
}
