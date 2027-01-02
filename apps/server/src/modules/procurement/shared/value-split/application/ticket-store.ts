/**
 * @module 책임: 번호표를 정하는 데 읽는 사실(공고, 자리에 든 계정, 사업자번호의 등록, 저장한 번호, 번호를 주기 전에 보인 값, K2 목록, 지난 투찰)과 번호를
 * 저장하는 port를 정의한다(ADR 0148 결정 3~8·10, ADR 0156).
 *
 * 조회 수는 공고 수, 계정 수, 사업장 수에 따라 늘지 않는다. 메서드마다 문장 수가 정해져 있고 모두 목록을 한 번에 받는다.
 */
import type { BaseRelativeBidRate, BidRate, Money, Temporal } from "@eatbid/domain";

import type { TransactionHandle } from "../../../../../platform/database/unit-of-work";
import type { LongComputation } from "../../../../../platform/event-loop/long-computation";
import type { BidDisplayEntry } from "../../../application/bid-display-ledger";
import type { AssignedValueMethod } from "../../../application/decide-business-value";
import type { SplitReason } from "../domain/plan-tickets";
import type { FirmBidMonth, TicketNotice } from "../domain/ticket-notice-fit";
import type { PassPeriod } from "../domain/ticket-order";
import type { SeenLine } from "./seen-ticket";

/** 지금 이용권이 있고 자리에 든 계정 하나다. 모두 고객이고, 체험 계정은 그 계정이 물을 때만 든다(ADR 0159). 점검 계정은 들지 않는다(ADR 0151). */
export interface SeatAccount {
  readonly workspaceId: bigint;
  /** 체험 계정인가. 고객의 뒤에 서고, 이 계정이 든 계획은 저장하지 않는다. */
  readonly trial: boolean;
  /** 지금 든 자리의 지역 코드다. 품목이 달라 자리가 여럿이어도 지역은 하나씩이다. */
  readonly areaCodes: readonly string[];
  /** 취소하지 않은 이용권 기간 전부다. 끝난 기간도 든다. */
  readonly passes: readonly PassPeriod[];
}

/** 번호 하나를 계정이 등록한 기록이다. 한 계정이 뺐다가 다시 등록하면 기록이 둘이다. */
export interface NumberRegistration {
  readonly registeredBusinessId: bigint;
  readonly workspaceId: bigint;
  readonly registeredAt: Temporal.Instant;
  /** 지금 등록해 둔 기록인가. 뺀 기록도 처음 등록한 시각을 알려 주므로 함께 받는다. */
  readonly active: boolean;
}

/** 사업자번호 하나의 차례를 정할 사실이다. */
export interface NumberProfile {
  readonly businessNumber: string;
  /** 이 번호가 가리키는 업체다. 원본에 없거나 업체 둘을 가리키면 null이다. */
  readonly supplierPartyId: bigint | null;
  /** 모든 고객 계정의 등록 기록이다. 묻지 않은 계정의 것도 든다. 체험 계정의 기록은 그 계정을 물었을 때만 든다. */
  readonly registrations: readonly NumberRegistration[];
}

/** 새로 저장할 번호 한 장이다. 화면의 금액과 %는 `cell`에서 같은 식으로 다시 만든다. */
export interface NewTicket {
  readonly auctionAttemptId: bigint;
  /** 이 번호를 가장 먼저 등록한, 공고가 자리에 열린 계정이다. 번호의 주인은 계정이 아니라 사업자번호다. */
  readonly workspaceId: bigint;
  readonly businessNumber: string;
  readonly registeredBusinessId: bigint;
  readonly baseAmount: Money;
  /** 이 공고·기초금액에서 준 차례(1부터)다. */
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

/** 고객 화면이 업체 하나에 보인 값 하나다. 처음 남긴 장부 줄의 근거를 그대로 든다. */
export interface ShownValue {
  readonly auctionAttemptId: bigint;
  readonly supplierPartyId: bigint;
  readonly method: Exclude<AssignedValueMethod, "national-rule">;
  readonly baseRelativeRate: BaseRelativeBidRate;
  /** 같은 값을 다시 보일 때 남길 장부 줄이다. 처음 줄과 같아야 줄이 늘지 않는다. */
  readonly entry: BidDisplayEntry;
}

/** 계정 하나의 화면이 공고 하나에서 보인, 번호의 값일 수 있는 한 줄이다. */
export interface AuctionSeenLine extends SeenLine {
  readonly auctionAttemptId: bigint;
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
  /** 이 공고의 K2를 만들 수 없다. 업체의 석 달 기록이 모자라거나, 공고에 마감이나 개찰 시각이 없어 계산하는 대상이 아니다. 앞서 만든 목록이 있으면 `ready`다. */
  | { readonly kind: "none" };

/** 공고마다, 업체마다의 K2 상태다. 물은 업체는 모두 있고, 최신 개정본을 찾지 못한 공고는 빠진다. */
export type TicketLists = ReadonlyMap<bigint, ReadonlyMap<bigint, TicketList>>;

/** 물은 공고와, 그 공고가 열릴 수 있는 계정이다. */
export interface TicketOpenings {
  /** 찾지 못한 공고는 빠진다. */
  readonly notices: ReadonlyMap<bigint, TicketNotice>;
  /** 물은 시각에 이용권이 있고 자리에 든 고객 계정 전부다. 묻는 계정이 체험 계정이면 그 계정도 든다. 어느 공고가 어느 계정에 열리는지는 여기서 정하지 않는다. */
  readonly accounts: readonly SeatAccount[];
}

export interface TicketStateQuery {
  readonly auctionAttemptIds: readonly bigint[];
}

export interface TicketState {
  /** 이 공고들에서 저장한 번호 전부다. 지금 자리에서 빠진 사업장의 번호도 든다. 저장한 순서다. */
  readonly tickets: readonly StoredTicket[];
  /**
   * 고객 화면이 보인 업체 값 전부이고, 나중에 보인 것이 앞이다. 한 업체가 본 값이 여럿일 수 있다. 번호를 받은 업체의 값도, 이용권이 끝났거나 자리에 들지 않은
   * 고객이 본 값도 든다. 어느 것이 번호를 주기 전에 본 값인지는 읽는 쪽이 정한다.
   */
  readonly shown: readonly ShownValue[];
}

export interface TicketStore {
  readNotices(transaction: TransactionHandle, auctionAttemptIds: readonly bigint[], work?: LongComputation): Promise<ReadonlyMap<bigint, TicketNotice>>;
  readOpenings(transaction: TransactionHandle, query: {
    /** 묻는 계정이다. 체험 계정만 이 값에 따라 답이 달라진다. 고객이 물을 때는 누가 물어도 같은 계정 목록이다. */
    readonly workspaceId: bigint;
    readonly auctionAttemptIds: readonly bigint[];
    readonly at: Temporal.Instant;
  }): Promise<TicketOpenings>;
  /** 이 계정들이 지금 등록해 둔 번호 전부다. */
  readNumbers(transaction: TransactionHandle, workspaceIds: readonly bigint[]): Promise<readonly NumberProfile[]>;
  /** 보인 값과 번호를 한 시점에서 읽는다. 번호를 먼저 읽고 보인 값을 나중에 읽으면, 그 사이에 저장하고 보인 번호를 번호를 주기 전에 본 값으로 잘못 본다. */
  readState(transaction: TransactionHandle, query: TicketStateQuery): Promise<TicketState>;
  /**
   * 이 사업자번호들이 받은 번호만 읽는다. 이미 개찰한 공고에서 쓴다. 마감 뒤에는 번호를 저장하지 않아 답이 바뀌지 않는다. 저장한 순서다.
   *
   * 지난 값은 긴 기간의 공고를 한 번에 물어 자기 계산(`work`)을 넘긴다. 이 읽기와 `readNotices`, `readBidMonths`는 줄을 옮기는 사이에 차례를 준다.
   * 비우면 취소 없이 차례만 나눈다.
   */
  readTickets(transaction: TransactionHandle, query: {
    readonly auctionAttemptIds: readonly bigint[];
    readonly businessNumbers: readonly string[];
  }, work?: LongComputation): Promise<readonly StoredTicket[]>;
  /** 이 계정의 화면이 이 공고들에서 마감 전에 보인 K2와 전국 규칙 줄이다. 이미 개찰한 공고에서 받은 번호를 이 계정이 봤는지 가릴 때 쓴다. */
  readSeenLines(transaction: TransactionHandle, query: {
    readonly workspaceId: bigint;
    readonly auctionAttemptIds: readonly bigint[];
  }, work?: LongComputation): Promise<readonly AuctionSeenLine[]>;
  /** 서비스가 번호를 처음 저장한 시각이다. 한 장도 없으면 null이다. 이보다 먼저 개찰한 공고에는 번호가 있을 수 없다. */
  firstTicketAt(transaction: TransactionHandle): Promise<Temporal.Instant | null>;
  readLists(transaction: TransactionHandle, query: {
    readonly auctionAttemptIds: readonly bigint[];
    readonly supplierPartyIds: readonly bigint[];
  }): Promise<TicketLists>;
  /** 업체마다 `[openedFrom, openedBefore)`에 개찰한 공고에 넣은 기록을 달·지역·품목으로 묶어 센 것이다. 견줄 공고들의 지역과 품목만 남겨 묶는다. */
  readBidMonths(transaction: TransactionHandle, query: {
    readonly supplierPartyIds: readonly bigint[];
    readonly openedFrom: Temporal.Instant;
    readonly openedBefore: Temporal.Instant;
    readonly areaIds: readonly bigint[];
    readonly itemIds: readonly bigint[];
  }, work?: LongComputation): Promise<readonly FirmBidMonth[]>;
  /** 이 공고들의 저장을 transaction이 끝날 때까지 줄 세운다. 얻는 순서가 늘 같아 서로 기다리다 멈추지 않는다. */
  lock(transaction: TransactionHandle, auctionAttemptIds: readonly bigint[]): Promise<void>;
  append(transaction: TransactionHandle, input: { readonly assignedAt: Temporal.Instant; readonly tickets: readonly NewTicket[] }): Promise<void>;
}
