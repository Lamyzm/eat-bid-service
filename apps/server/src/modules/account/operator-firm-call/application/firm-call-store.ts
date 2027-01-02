/**
 * @module 책임: 업체 통화 use case가 한 거래 안에서 쓰는 port를 소유한다(ADR 0158). 무엇을 언제 쓰는지는 use case가 정하고 여기서는 한 가지씩만 쓴다.
 *
 * 잠그는 차례는 운영자 → 업체 → 목록이다. 거꾸로 잡으면 두 사람이 서로를 기다린다.
 */
import type { OperatorCallDifficulty, OperatorCallResult, OperatorFirmPhoneSourceKind } from "@eatbid/contracts";
import type { Temporal } from "@eatbid/domain";

import type { TransactionHandle } from "../../../../platform/database/unit-of-work";
import type { KstDate } from "../../../procurement/domain/kst-day";

interface FirmWrite {
  readonly supplierPartyId: bigint;
  readonly principalId: bigint;
  readonly at: Temporal.Instant;
}

export interface OwnCallRecord {
  readonly supplierPartyId: bigint;
  readonly startedAt: Temporal.Instant;
  /** 전화를 건 번호의 출처다. 출처를 적기 전의 통화는 null이다. */
  readonly phoneSource: OperatorFirmPhoneSourceKind | null;
  readonly result: OperatorCallResult | null;
}

export interface FirmCallStore {
  lockOperator(transaction: TransactionHandle, principalId: bigint): Promise<void>;
  /** 연락 기록과 `전화하지 않을 업체` 쓰기와 같은 잠금이다. */
  lockFirm(transaction: TransactionHandle, supplierPartyId: bigint): Promise<void>;
  /** 목록의 수와 차례를 정하는 쓰기만 잡는다. */
  lockList(transaction: TransactionHandle): Promise<void>;

  addToList(transaction: TransactionHandle, input: FirmWrite): Promise<void>;
  removeFromList(transaction: TransactionHandle, supplierPartyId: bigint): Promise<void>;
  saveOrder(transaction: TransactionHandle, supplierPartyIds: readonly bigint[]): Promise<void>;

  /** 이미 누가 맡았으면 바꾼다. */
  hold(transaction: TransactionHandle, input: FirmWrite): Promise<void>;
  releaseHold(transaction: TransactionHandle, supplierPartyId: bigint): Promise<void>;

  /** 내 열린 통화와 이 업체의 열린 통화를 결과 없이 닫는다. */
  closeOpenCalls(transaction: TransactionHandle, input: FirmWrite): Promise<void>;
  startCall(transaction: TransactionHandle, input: FirmWrite & { readonly phoneSource: OperatorFirmPhoneSourceKind }): Promise<bigint>;
  /** 다른 사람이 시작한 통화면 null이다. */
  ownCall(transaction: TransactionHandle, callId: bigint, principalId: bigint): Promise<OwnCallRecord | null>;
  /** 이미 끝난 통화면 그대로 둔다. */
  leaveCall(transaction: TransactionHandle, callId: bigint, at: Temporal.Instant): Promise<void>;
  recordResult(transaction: TransactionHandle, input: {
    readonly callId: bigint;
    readonly result: OperatorCallResult;
    readonly difficulties: readonly OperatorCallDifficulty[];
    readonly noteId: bigint | null;
    readonly at: Temporal.Instant;
  }): Promise<void>;

  addPhoneNote(transaction: TransactionHandle, input: FirmWrite & { readonly body: string }): Promise<bigint>;
  changeNextContact(
    transaction: TransactionHandle,
    input: FirmWrite & { readonly nextContactOn: KstDate | null; readonly noteId: bigint | null },
  ): Promise<void>;
  /** 목록에서도 빠지고, 맡은 사람과 다시 연락할 날도 비워진다. */
  declineFirm(transaction: TransactionHandle, input: Pick<FirmWrite, "supplierPartyId" | "principalId"> & { readonly reason: string }): Promise<void>;
  /** 전화를 건 번호를 모든 출처에서 비운다. 통화를 시작한 뒤에 새로 적은 번호는 남긴다. */
  clearWrongPhone(
    transaction: TransactionHandle,
    input: Pick<FirmWrite, "supplierPartyId" | "at"> & Pick<OwnCallRecord, "phoneSource" | "startedAt">,
  ): Promise<void>;
  /** 번호를 모두 비우고 서버가 다시 가져오지 않게 한다. */
  clearRefusedPhones(transaction: TransactionHandle, input: Pick<FirmWrite, "supplierPartyId" | "at">): Promise<void>;
}
