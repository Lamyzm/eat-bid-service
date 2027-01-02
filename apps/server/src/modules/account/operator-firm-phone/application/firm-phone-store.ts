/** @module 책임: 업체 전화번호 use case가 한 거래 안에서 쓰는 port를 소유한다(ADR 0160). 언제 쓰는지는 use case가 정하고 여기서는 한 가지씩만 쓴다. */
import type { OperatorFirmPhoneSource, OperatorFirmPhoneSourceKind } from "@eatbid/contracts";
import type { Temporal } from "@eatbid/domain";

import type { TransactionHandle } from "../../../../platform/database/unit-of-work";
import type { FirmPhoneEntry } from "../../shared/firm-phones/domain/firm-phone";

interface PhoneWrite {
  readonly supplierPartyId: bigint;
  readonly at: Temporal.Instant;
}

export interface FirmPhoneStore {
  /** 전화번호가 하나라도 적힌 업체다. */
  holders(transaction: TransactionHandle): Promise<readonly bigint[]>;
  /** 통화와 연락 기록 쓰기와 같은 잠금이다. */
  lockFirm(transaction: TransactionHandle, supplierPartyId: bigint): Promise<void>;
  /** 출처의 차례로 온다. 업체가 없으면 null이다. */
  entries(transaction: TransactionHandle, supplierPartyId: bigint): Promise<readonly FirmPhoneEntry[] | null>;
  save(
    transaction: TransactionHandle,
    input: PhoneWrite & { readonly principalId: bigint; readonly phoneNumber: string; readonly source: OperatorFirmPhoneSource },
  ): Promise<void>;
  /** 앞에 고른 번호는 칸에 남는다. */
  choose(transaction: TransactionHandle, input: PhoneWrite & { readonly source: OperatorFirmPhoneSourceKind }): Promise<void>;
  remove(transaction: TransactionHandle, input: PhoneWrite & { readonly source: OperatorFirmPhoneSourceKind }): Promise<void>;
}
