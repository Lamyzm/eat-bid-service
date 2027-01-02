/** @module 책임: 업체마다 하나인 투찰 기록 링크를 저장하고 찾는 port를 소유한다(ADR 0163). */
import type { Temporal } from "@eatbid/domain";

import type { TransactionHandle } from "../../../../platform/database/unit-of-work";
import type { RecordLink } from "../domain/record-link";

export interface FirmRecordLinkStore {
  /** 끄지 않은 링크다. 기한이 지난 것도 준다. 업체마다 하나뿐이다. */
  current(transaction: TransactionHandle, supplierPartyId: bigint): Promise<RecordLink | null>;
  /** 끄지 않은 링크가 있으면 값은 두고 기한만 늘리고, 없으면 `link`를 새로 적는다. 저장한 링크를 준다. */
  open(transaction: TransactionHandle, input: {
    readonly supplierPartyId: bigint;
    readonly principalId: bigint;
    readonly at: Temporal.Instant;
    readonly link: RecordLink;
  }): Promise<RecordLink>;
  revoke(transaction: TransactionHandle, input: {
    readonly supplierPartyId: bigint;
    readonly principalId: bigint;
    readonly at: Temporal.Instant;
  }): Promise<void>;
  /** 지금 열 수 있는 링크의 업체다. 없는 값, 끈 링크, 기한이 지난 링크는 모두 null이다. */
  openedFirm(transaction: TransactionHandle, token: string, now: Temporal.Instant): Promise<bigint | null>;
}
