/** @module 책임: 값 배정 순서 화면이 읽는 배정 줄, 공고 지역·머리, 사업장, 개찰 사실의 port와 record를 선언한다(#1395). */
import type { BaseRelativeBidRate, Money, Temporal } from "@eatbid/domain";

import type { TransactionHandle } from "../../../../platform/database/unit-of-work";
import type { EligibilityAreaRecord } from "../../application/area-analysis-reader";
import type { AuctionLedgerFactRecord } from "../../application/auction-ledger-reader";
import type { StoredWinRatio } from "../domain/value-order-tally";

/** `app.value_split_assignment`의 줄 하나다. */
export interface ValueOrderLineRecord {
  readonly workspaceId: bigint;
  readonly registeredBusinessId: bigint;
  readonly auctionAttemptId: bigint;
  readonly baseAmount: Money;
  readonly sequence: number;
  readonly rate: BaseRelativeBidRate;
  readonly amount: Money;
  readonly expected: StoredWinRatio | null;
  readonly firstExpected: StoredWinRatio | null;
  readonly expectedRoundCount: number | null;
  readonly ruleVersion: string;
  readonly assignedAt: Temporal.Instant;
}

export interface ValueOrderWindow {
  readonly from: Temporal.Instant;
  readonly before: Temporal.Instant;
}

export interface ValueOrderBusinessRecord {
  readonly registeredBusinessId: bigint;
  readonly businessNumber: string;
  /** 사업자번호가 가리키는 업체다. 아직 관측하지 못했거나(`unobserved`) 업체 둘 이상을 가리키면(`conflict`) 번호가 없다. */
  readonly supplier:
    | { readonly kind: "linked"; readonly supplierPartyId: bigint; readonly label: string | null }
    | { readonly kind: "unobserved" }
    | { readonly kind: "conflict" };
}

/** 최신 개정본에서 읽은 공고 머리다. */
export interface ValueOrderNoticeHeadRecord {
  readonly openedAt: Temporal.Instant | null;
  readonly organizationLabel: string | null;
  readonly itemLabel: string | null;
}

/** 회차 사실과, 그 명단에서 물은 업체마다의 투찰이다. 명단에 없는 업체는 `bids`에 없다. */
export interface ValueOrderRoundRecord {
  /** 명단 줄이 하나도 없으면 `rosterObserved`는 거짓이다. */
  readonly round: Omit<AuctionLedgerFactRecord, "supplierPartyId">;
  /** 원천이 이 공고의 상태를 유찰로 보냈는가다. 유찰 공고에는 명단이 오지 않을 수 있다. */
  readonly sourceFailed: boolean;
  readonly bids: ReadonlyMap<bigint, ValueOrderBidRecord>;
}

export interface ValueOrderBidRecord {
  readonly bidCount: number;
  readonly lowestRate: AuctionLedgerFactRecord["ownLowestRate"];
  readonly lowestValidRate: AuctionLedgerFactRecord["ownLowestValidRate"];
  /** 가장 낮은 투찰과 하한 이상에서 가장 낮은 투찰의 금액이다. 원천이 금액을 주지 않았으면 null이다. */
  readonly lowestAmount: Money | null;
  readonly lowestValidAmount: Money | null;
}

export interface ValueOrderReader {
  /** 가장 이른 배정 시각이다. 배정이 없으면 null이다. */
  firstAssignedAt(snapshot: TransactionHandle): Promise<Temporal.Instant | null>;
  /**
   * 고객과 공고의 짝 가운데 첫 배정이 창 안인 짝의 모든 배정 줄이다. 창이 끝난 뒤 나중에 연 사업장의 줄도 함께 온다 — 빼면 같은 공고의 순서가 끊긴다.
   */
  lines(snapshot: TransactionHandle, window: ValueOrderWindow): Promise<readonly ValueOrderLineRecord[]>;
  /** 공고마다 최신 개정본의 참가제한지역이다. 관측이 없는 공고는 열쇠가 없다. */
  areas(snapshot: TransactionHandle, auctionAttemptIds: readonly bigint[]): Promise<ReadonlyMap<bigint, readonly EligibilityAreaRecord[]>>;
  heads(snapshot: TransactionHandle, auctionAttemptIds: readonly bigint[]): Promise<ReadonlyMap<bigint, ValueOrderNoticeHeadRecord>>;
  /** 뺀 사업장도 온다. 지난 배정은 사업장을 뺀 뒤에도 남는다. */
  businesses(snapshot: TransactionHandle, registeredBusinessIds: readonly bigint[]): Promise<ReadonlyMap<bigint, ValueOrderBusinessRecord>>;
  /** 창 안에 개찰한 회차만 온다. `pairs`는 물을 (공고, 업체) 짝이고, 업체를 모르는 공고는 `auctionAttemptIds`에만 있다. */
  rounds(snapshot: TransactionHandle, input: {
    readonly auctionAttemptIds: readonly bigint[];
    readonly pairs: readonly { readonly auctionAttemptId: bigint; readonly supplierPartyId: bigint }[];
    readonly openedFrom: Temporal.Instant;
    readonly openedBefore: Temporal.Instant;
  }): Promise<ReadonlyMap<bigint, ValueOrderRoundRecord>>;
}
