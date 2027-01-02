/** @module 책임: 기록 한 장이 누구의 것이고 어디로 연락하는지를 읽는 port와 그 형태를 소유한다(ADR 0163). */
import type { TransactionHandle } from "../../../../platform/database/unit-of-work";

export interface RecordHolder {
  readonly name: string | null;
  /** eaT 명단에서 관측한 번호다. 가리지 않은 값이라 응답에 그대로 싣지 않는다. */
  readonly businessNumber: string | null;
  /** 운영자가 고객 화면에 적어 둔 번호다. */
  readonly contactPhoneNumber: string | null;
}

export interface RecordHolderReader {
  holder(transaction: TransactionHandle, supplierPartyId: bigint): Promise<RecordHolder>;
}
