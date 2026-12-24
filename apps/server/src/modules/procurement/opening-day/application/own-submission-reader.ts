/**
 * @module 책임: 개찰 하루에 업체들이 명단에 적어 낸 금액과 원천 순위, 같은 공고의 낙찰 금액을 업체·공고마다 하나씩 읽는 port를 소유한다. 장부 사실은
 * 투찰률에서 환산한 금액만 실으므로 낙찰값과의 원 차이를 말할 재료를 여기서 읽는다.
 */
import type { Money } from "@eatbid/domain";

import type { TransactionHandle } from "../../../../platform/database/unit-of-work";
import type { AuctionLedgerWindow } from "../../application/auction-ledger-reader";

export interface OwnSubmissionRecord {
  readonly auctionAttemptId: bigint;
  readonly supplierPartyId: bigint;
  /** 장부가 `넣은 값`으로 고른 줄(쓸 수 있는 투찰률 가운데 가장 낮은 줄)의 금액이다. 금액을 관측하지 못했으면 null이다. */
  readonly amount: Money | null;
  /** 그 줄에 eaT가 매긴 순위다. 다시 매기지 않는다. 원천이 비웠으면 null이다. */
  readonly rank: number | null;
  /** eaT가 낙찰로 정한 줄의 금액이다. 낙찰이 없거나 그 줄의 금액을 관측하지 못했으면 null이다. */
  readonly awardedAmount: Money | null;
}

export interface OwnSubmissionReader {
  /** 회차 요약(ADR 0140)이 고른 개정본의 명단에서만 읽는다. 장부 사실과 같은 스냅샷에서 부른다. */
  find(snapshot: TransactionHandle, input: AuctionLedgerWindow & {
    readonly supplierPartyIds: readonly bigint[];
  }): Promise<readonly OwnSubmissionRecord[]>;
}
