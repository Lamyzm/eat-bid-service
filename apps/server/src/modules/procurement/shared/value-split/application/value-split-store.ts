/**
 * @module 책임: 한 계정의 사업장끼리 나눈 값의 배정 기록을 읽고 쌓는 port를 정의한다(ADR 0142, #1347). 기록은 고치거나 지우지 않는다.
 */
import type { BidRate, CanonicalDecimal, Money, Temporal } from "@eatbid/domain";

import type { TransactionHandle } from "../../../../../platform/database/unit-of-work";
import type { AssignedValueMethod } from "../../../application/decide-business-value";
import type { SplitReason } from "../domain/plan-value-split";

/** 배정 하나다. 화면에 보이는 금액과 %는 `cell`과 기초금액·하한율에서 같은 식으로 다시 만든다. */
export interface ValueSplitAssignment {
  readonly auctionAttemptId: bigint;
  readonly registeredBusinessId: bigint;
  readonly baseAmount: Money;
  /** 이 계정이 이 공고·기초금액에서 몇 번째로 배정한 값인가다(1부터). */
  readonly sequence: number;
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
  /** 다음 값을 고를 때 지난 회차를 쓴 업체다. 회차 없이 정했으면 null이다. */
  readonly basisSupplierPartyId: bigint | null;
  readonly expectation: SplitExpectation;
}

/**
 * 관리자가 "첫 번째로 받았다면"과 견주는 재료다. 기대 낙찰은 이 사업장 업체의 지난 회차에 그 값을 넣었을 때의 평균 낙찰 확률(0~1)이다. 받은 값은 그때
 * 이 계정이 배정해 둔 다른 값들과 함께, 첫 값은 혼자 넣은 것으로 센다. 견줄 회차가 모자라면 확률과 회차 수가 null이다.
 */
export interface SplitExpectation {
  readonly winRatio: CanonicalDecimal | null;
  /** 첫 번째로 받았다면 받을 칸이다. 자기 값도 전국 규칙 값도 없으면 null이다. */
  readonly firstCell: number | null;
  readonly firstWinRatio: CanonicalDecimal | null;
  readonly roundCount: number | null;
}

/** 읽은 배정이다. 번호가 작을수록 먼저 배정했다. */
export interface StoredValueSplitAssignment extends ValueSplitAssignment {
  readonly assignmentId: bigint;
  readonly workspaceId: bigint;
  readonly businessNumber: string;
}

export interface ValueSplitState {
  /** 이 계정의 배정 전부(빠진 사업장 포함)다. 번호 순이다. */
  readonly assignments: readonly StoredValueSplitAssignment[];
  /** `businessNumbers`의 사업장이 다른 계정에서 받은 자기 배정이다. 번호 순이다. 그 계정에 있는 다른 업체의 배정은 담지 않는다. */
  readonly elsewhere: readonly StoredValueSplitAssignment[];
  /** 이 계정이 업체 값을 이미 본 공고다. 배정이 없는데 여기 있으면 나누기를 켜기 전에 본 공고다. */
  readonly shownAuctionIds: ReadonlySet<bigint>;
}

export interface ValueSplitQuery {
  readonly workspaceId: bigint;
  /** 이번에 값을 정할 사업장의 사업자번호다. 같은 번호가 다른 계정에서 받은 배정을 이어받는 데만 쓴다. */
  readonly businessNumbers: readonly string[];
  readonly auctionAttemptIds: readonly bigint[];
}

/** 번호 순서를 정할 지난 투찰이다. 창은 `[openedFrom, openedBefore)`이고 양끝은 배정하는 시각으로 정한다. */
export interface RecentBidderQuery {
  readonly auctionAttemptIds: readonly bigint[];
  readonly supplierPartyIds: readonly bigint[];
  readonly openedFrom: Temporal.Instant;
  readonly openedBefore: Temporal.Instant;
}

export interface ValueSplitStore {
  /** 배정과 "이미 본 공고"를 한 문장 시점에서 읽는다. 따로 읽으면 다른 요청이 그 사이에 배정하고 보인 공고를 옛 공고로 잘못 본다. */
  read(transaction: TransactionHandle, query: ValueSplitQuery): Promise<ValueSplitState>;
  /** 이 계정과, 이 사업자번호들의 배정을 transaction이 끝날 때까지 줄 세운다. 얻는 순서가 늘 같아 서로 기다리다 멈추지 않는다. */
  lock(transaction: TransactionHandle, query: Pick<ValueSplitQuery, "workspaceId" | "businessNumbers">): Promise<void>;
  /**
   * 공고마다, 창 안에서 그 공고와 참가제한지역이 겹치고 품목도 겹치는 공고에 넣은 업체다. 어느 한쪽의 품목을 모르면 지역만 본다. 참가제한지역을 모르는
   * 공고는 map에 없다.
   */
  recentBidders(transaction: TransactionHandle, query: RecentBidderQuery): Promise<ReadonlyMap<bigint, ReadonlySet<bigint>>>;
  append(transaction: TransactionHandle, input: {
    readonly workspaceId: bigint;
    readonly assignedAt: Temporal.Instant;
    readonly ruleVersion: string;
    readonly assignments: readonly ValueSplitAssignment[];
  }): Promise<void>;
}
