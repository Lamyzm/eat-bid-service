/**
 * @module 책임: 번호표를 정하는 데 읽는 사실(묶음의 사업자번호, 저장한 번호, 켜기 전에 보인 값, K2 목록, 공고와 지난 투찰)과 번호를 저장하는 port를
 * 정의한다(ADR 0148 결정 3~8, 10).
 *
 * 조회 수는 공고 수와 사업장 수에 따라 늘지 않는다. 메서드마다 문장 수가 정해져 있고 모두 목록을 한 번에 받는다.
 */
import type { BaseRelativeBidRate, BidRate, Money, Temporal } from "@eatbid/domain";

import type { TransactionHandle } from "../../../../../platform/database/unit-of-work";
import type { LongComputation } from "../../../../../platform/event-loop/long-computation";
import type { BidDisplayEntry } from "../../../application/bid-display-ledger";
import type { AssignedValueMethod } from "../../../application/decide-business-value";
import type { NumberGroupFacts } from "../domain/number-group";
import type { SplitReason } from "../domain/plan-value-split";
import type { FirmBidMonth, TicketNotice } from "../domain/ticket-notice-fit";
import type { PassPeriod } from "../domain/ticket-order";

/** 사업자번호 하나의 묶음과 차례를 정할 사실이다. */
export interface NumberProfile {
  readonly businessNumber: string;
  readonly facts: NumberGroupFacts;
  /** 이 번호를 등록한 계정마다의 취소하지 않은 이용권 기간이다. */
  readonly passes: ReadonlyMap<bigint, readonly PassPeriod[]>;
  /** 이 번호가 가리키는 업체다. 원본에 없거나 업체 둘을 가리키면 null이다. */
  readonly supplierPartyId: bigint | null;
  /** 등록 기록마다 운영자가 정한 참가제한지역이다. */
  readonly operatorAreaIds: ReadonlyMap<bigint, readonly bigint[]>;
}

/** 새로 저장할 번호 한 장이다. 화면의 금액과 %는 `cell`에서 같은 식으로 다시 만든다. */
export interface NewTicket {
  readonly auctionAttemptId: bigint;
  /** 묶음의 기준 계정이다. */
  readonly workspaceId: bigint;
  readonly businessNumber: string;
  readonly registeredBusinessId: bigint;
  readonly baseAmount: Money;
  /** 이 묶음이 이 공고·기초금액에서 준 차례(1부터)다. */
  readonly sequence: number;
  /** 차례를 정할 때 센 투찰 수다. */
  readonly orderingBidCount: number;
  readonly floorRate: BidRate;
  /** 하한 기준액에 곱한 배수의 0.0001 단위 정수다. */
  readonly cell: number;
  readonly amount: Money;
  readonly reason: SplitReason;
  readonly method: AssignedValueMethod;
  readonly methodVersion: string;
  readonly basisPeriod: string | null;
  readonly basisObservedThrough: Temporal.Instant | null;
  readonly basisCount: number | null;
  /** 값 목록을 낸 업체다. 전국 규칙이면 null이다. */
  readonly basisSupplierPartyId: bigint | null;
}

/** 저장한 번호다. `ticketId`가 작을수록 먼저 저장했다. */
export interface StoredTicket extends NewTicket {
  readonly ticketId: bigint;
}

/** 번호를 받지 않은 업체에 화면이 마지막으로 보인 값이다. 처음 남긴 장부 줄의 근거를 그대로 든다. */
export interface ShownValue {
  readonly auctionAttemptId: bigint;
  readonly supplierPartyId: bigint;
  readonly method: Exclude<AssignedValueMethod, "national-rule">;
  readonly baseRelativeRate: BaseRelativeBidRate;
  /** 같은 값을 다시 보일 때 남길 장부 줄이다. 처음 줄과 같아야 줄이 늘지 않는다. */
  readonly entry: BidDisplayEntry;
}

/** 업체 하나가 공고 하나에서 가진 K2의 상태다. */
export type TicketList =
  | {
    readonly kind: "ready";
    readonly supplierPartyId: bigint;
    /** 이 업체의 K2다. */
    readonly ownCell: number;
    /** 첫 칸이 `ownCell`인 값 목록이다. 목록을 모르는 값 작업이 쓴 줄이면 null이다. */
    readonly cells: readonly number[] | null;
    /** 모형 sha256 앞 12자리다. */
    readonly modelVersion: string;
    readonly trainingPeriod: string;
    readonly memoryRounds: number;
    /** 이 줄을 실제로 계산한 build의 계산 시각이다. 줄을 옮겨 담은 활성 build의 시각이 아니다. */
    readonly computedAt: Temporal.Instant;
  }
  /** 계산 대상인 업체인데 이 공고의 목록이 아직 없거나, 계산한 뒤 공고의 입력이 바뀌었다. */
  | { readonly kind: "pending" }
  /** 아직 한 번도 계산하지 않은 업체다. 막 등록한 업체가 그렇다. */
  | { readonly kind: "waiting" }
  /** 석 달 기록이 모자라 이 공고의 K2를 만들 수 없다. 기록이 넉넉하던 때 만든 목록이 있으면 `ready`다. */
  | { readonly kind: "too-few-records" };

/** 공고마다, 업체마다의 K2 상태다. 물은 업체는 모두 있고, 최신 개정본을 찾지 못한 공고는 빠진다. */
export type TicketLists = ReadonlyMap<bigint, ReadonlyMap<bigint, TicketList>>;

/** 이 묶음들의 번호와, 이 사업자번호들이 다른 묶음에서 받은 번호를 찾는 조건이다. */
export interface TicketQuery {
  readonly auctionAttemptIds: readonly bigint[];
  readonly groupWorkspaceIds: readonly bigint[];
  readonly businessNumbers: readonly string[];
}

export interface TicketStateQuery extends TicketQuery {
  readonly supplierPartyIds: readonly bigint[];
  /** 장부를 찾을 계정이다. 묶음의 번호를 등록한 적이 있는 계정 전부다. */
  readonly ledgerWorkspaceIds: readonly bigint[];
}

export interface TicketState {
  /** 이 묶음들의 번호와, 물은 사업자번호가 다른 묶음에서 받은 번호다. 저장한 순서다. */
  readonly tickets: readonly StoredTicket[];
  /** (공고, 업체)마다 마지막으로 보인 업체 값이다. 번호를 받은 업체의 값도 든다. 켜기 전에 본 값인지는 읽는 쪽이 정한다. */
  readonly shown: readonly ShownValue[];
}

export interface TicketStore {
  /**
   * 물은 번호와, 그 번호를 등록했거나 운영자가 정해 둔 계정들의 번호 전부다. 묶음은 여기서 정하지 않는다 — 호출자가 `groupWorkspaceOf`로 거른다.
   */
  readNumbers(transaction: TransactionHandle, query: {
    readonly businessNumbers: readonly string[];
    readonly at: Temporal.Instant;
  }): Promise<readonly NumberProfile[]>;
  /** 보인 값을 먼저, 번호를 나중에 읽는다. 거꾸로 읽으면 그 사이에 저장하고 보인 번호를 켜기 전에 본 값으로 잘못 본다. */
  readState(transaction: TransactionHandle, query: TicketStateQuery): Promise<TicketState>;
  /**
   * 저장한 번호만 읽는다. 이미 개찰한 공고에서 쓴다 — 마감 뒤에는 번호를 저장하지 않아 답이 바뀌지 않는다. 저장한 순서다.
   *
   * 지난 값은 긴 기간의 공고를 한 번에 물어 자기 계산(`work`)을 넘긴다. 이 읽기와 아래 `readNotices`, `readBidMonths`는 줄을 옮기는 사이에 차례를
   * 준다. 비우면 취소 없이 차례만 나눈다.
   */
  readTickets(transaction: TransactionHandle, query: TicketQuery, work?: LongComputation): Promise<readonly StoredTicket[]>;
  /** 서비스가 번호를 처음 저장한 시각이다. 한 장도 없으면 null이다. 이보다 먼저 개찰한 공고에는 번호가 있을 수 없다. */
  firstTicketAt(transaction: TransactionHandle): Promise<Temporal.Instant | null>;
  readLists(transaction: TransactionHandle, query: {
    readonly auctionAttemptIds: readonly bigint[];
    readonly supplierPartyIds: readonly bigint[];
  }): Promise<TicketLists>;
  readNotices(transaction: TransactionHandle, auctionAttemptIds: readonly bigint[], work?: LongComputation): Promise<ReadonlyMap<bigint, TicketNotice>>;
  /** 업체마다 `[openedFrom, openedBefore)`에 개찰한 공고에 넣은 기록을 달·지역·품목으로 묶어 센 것이다. 견줄 공고들의 지역과 품목만 남겨 묶는다. */
  readBidMonths(transaction: TransactionHandle, query: {
    readonly supplierPartyIds: readonly bigint[];
    readonly openedFrom: Temporal.Instant;
    readonly openedBefore: Temporal.Instant;
    readonly areaIds: readonly bigint[];
    readonly itemIds: readonly bigint[];
  }, work?: LongComputation): Promise<readonly FirmBidMonth[]>;
  /** 이 묶음들과 번호들의 저장을 transaction이 끝날 때까지 줄 세운다. 얻는 순서가 늘 같아 서로 기다리다 멈추지 않는다. */
  lock(transaction: TransactionHandle, query: Pick<TicketStateQuery, "groupWorkspaceIds" | "businessNumbers">): Promise<void>;
  append(transaction: TransactionHandle, input: { readonly assignedAt: Temporal.Instant; readonly tickets: readonly NewTicket[] }): Promise<void>;
}
