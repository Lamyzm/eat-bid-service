/** @module 책임: 업체 통화 use case가 지금 상태를 읽는 port와 그 record 형태를 소유한다(ADR 0158). 쓰기 거래도 잠근 뒤 이 port로 지금 값을 읽는다. */
import type { AuctionItemAtom, OperatorCallDifficulty, OperatorCallResult, OperatorFirmPhoneSource } from "@eatbid/contracts";
import type { Temporal } from "@eatbid/domain";

import type { TransactionHandle } from "../../../../platform/database/unit-of-work";
import type { KstDate } from "../../../procurement/domain/kst-day";
import type { CallListEntry, FirmHold, OpenCall } from "../domain/call-rules";

export type FirmLastContact =
  | { readonly kind: "call"; readonly result: OperatorCallResult; readonly at: Temporal.Instant; readonly principalId: bigint }
  | { readonly kind: "note"; readonly channel: "phone" | "message"; readonly at: Temporal.Instant; readonly principalId: bigint };

/** 전화에 쓰려고 고른 번호다. */
export interface FirmPhone {
  readonly phoneNumber: string;
  readonly source: OperatorFirmPhoneSource;
  readonly confirmedOn: KstDate | null;
  readonly updatedAt: Temporal.Instant;
}

/** 업체 하나의 연락 상태다. 기한이 지난 맡기와 오래된 통화도 그대로 온다. 지금 것인지는 `call-rules`가 가른다. */
export interface FirmCallState {
  readonly supplierPartyId: bigint;
  readonly supplierLabel: string | null;
  readonly inList: boolean;
  readonly declined: boolean;
  readonly phone: FirmPhone | null;
  readonly nextContactOn: KstDate | null;
  /** 다시 연락할 날을 마지막으로 잡거나 비운 시각이다. */
  readonly nextContactChangedAt: Temporal.Instant | null;
  readonly lastContact: FirmLastContact | null;
  readonly hold: FirmHold | null;
  readonly openCall: OpenCall | null;
}

export interface EndedFirmCall {
  readonly callId: bigint;
  readonly principalId: bigint;
  readonly startedAt: Temporal.Instant;
  readonly endedAt: Temporal.Instant;
  readonly result: OperatorCallResult | null;
  readonly difficulties: readonly OperatorCallDifficulty[];
  readonly noteId: bigint | null;
}

export interface FirmCallReader {
  /** 담은 업체다. 저장한 차례다. */
  listEntries(transaction: TransactionHandle): Promise<readonly CallListEntry[]>;
  /** 없는 업체는 빠진다. */
  states(transaction: TransactionHandle, supplierPartyIds: readonly bigint[]): Promise<ReadonlyMap<bigint, FirmCallState>>;
  /** 기록을 보낸 통화가 있는 업체다. 최근에 보낸 순이다. */
  recordSentFirms(transaction: TransactionHandle): Promise<readonly { readonly supplierPartyId: bigint; readonly sentOn: KstDate }[]>;
  /** 연락한 적이 있거나 다시 연락할 날이 잡힌 업체다. */
  contactedFirms(transaction: TransactionHandle): Promise<readonly {
    readonly supplierPartyId: bigint;
    readonly lastContactedOn: KstDate | null;
    readonly nextContactOn: KstDate | null;
  }[]>;
  /** 지금 계정이 든 자리다. */
  accountSeats(transaction: TransactionHandle): Promise<readonly {
    readonly workspaceId: bigint;
    readonly areaCodeValueId: bigint;
    readonly item: AuctionItemAtom;
  }[]>;
  /** 권한을 받은 적이 있는 운영자다. 권한을 뺀 사람이 남긴 통화에도 이름이 있어야 한다. */
  operators(transaction: TransactionHandle): Promise<readonly { readonly principalId: bigint; readonly name: string | null }[]>;
  /** 끝난 통화다. 최근 순이다. */
  endedCalls(transaction: TransactionHandle, supplierPartyId: bigint, limit: number): Promise<readonly EndedFirmCall[]>;
}
