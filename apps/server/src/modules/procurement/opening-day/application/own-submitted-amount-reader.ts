/**
 * @module 책임: 개찰 하루에 업체들이 명단에 적어 낸 금액을 업체·공고마다 하나씩 읽는 port를 소유한다. 장부 사실은 투찰률에서 환산한 금액만 싣기
 * 때문에 하루 그림에서 내 점을 찾을 원래 금액을 여기서 읽는다.
 */
import type { Money } from "@eatbid/domain";

import type { TransactionHandle } from "../../../../platform/database/unit-of-work";
import type { AuctionLedgerWindow } from "../../application/auction-ledger-reader";

export interface OwnSubmittedAmountRecord {
  readonly auctionAttemptId: bigint;
  readonly supplierPartyId: bigint;
  /** 장부가 `넣은 값`으로 고른 줄(쓸 수 있는 투찰률 가운데 가장 낮은 줄)의 금액이다. 금액을 관측하지 못했으면 null이다. */
  readonly amount: Money | null;
}

export interface OwnSubmittedAmountReader {
  /** 활성 회차 요약이 고정한 개정본의 명단에서만 읽는다. 장부 사실과 같은 스냅샷에서 부른다. */
  find(snapshot: TransactionHandle, input: AuctionLedgerWindow & {
    readonly supplierPartyIds: readonly bigint[];
  }): Promise<readonly OwnSubmittedAmountRecord[]>;
}
