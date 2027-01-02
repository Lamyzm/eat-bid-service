/** @module 책임: 지금 발행의 업체 값 비교를 목록과 업체 하나로 읽는 use case와 그 저장 port를 소유한다(ADR 0162). */
import type { CanonicalDecimal, Temporal } from "@eatbid/domain";
import { Effect } from "effect";

import type { TransactionHandle, UnitOfWork } from "../../../../platform/database/unit-of-work";

export interface ComparisonPublication {
  /** KST 개찰 달(`YYYY-MM`)이고 양 끝을 포함한다. */
  readonly fromMonth: string;
  readonly throughMonth: string;
  readonly computedAt: Temporal.Instant;
}

/** `comparedBidCount`의 공고 안에서 센 수다. 업체의 전체 낙찰 수가 아니다. */
export interface ComparisonCounts {
  readonly comparedBidCount: number;
  readonly actualAwardCount: number;
  readonly replayAwardCount: number;
  /** 저장한 값을 더한 뒤 소수 첫째 자리로 한 번 반올림한 수다. */
  readonly expectedAwardCount: CanonicalDecimal;
}

export interface ComparedFirm extends ComparisonCounts {
  readonly supplierPartyId: bigint;
}

export interface ComparedMonth extends ComparisonCounts {
  readonly month: string;
}

export interface FirmValueComparisonList {
  /** 넣은 발행이 없으면 null이다. */
  readonly publication: ComparisonPublication | null;
  readonly firms: readonly ComparedFirm[];
}

export type FirmValueComparison =
  | {
      readonly status: "compared";
      readonly publication: ComparisonPublication;
      readonly total: ComparedFirm;
      readonly months: readonly ComparedMonth[];
    }
  | { readonly status: "not-published" }
  | { readonly status: "no-comparable-notice"; readonly publication: ComparisonPublication };

export interface FirmValueComparisonReader {
  /** 가장 나중에 넣은 발행 하나의 업체 합계다. */
  list(transaction: TransactionHandle): Promise<FirmValueComparisonList>;
  firm(transaction: TransactionHandle, supplierPartyId: bigint): Promise<FirmValueComparison>;
}

/** 저장소에 닿지 못했거나 저장된 값을 읽을 수 없다. 발행이 없다고 답하지 않는다. */
export class FirmValueComparisonUnavailable extends Error {
  constructor(cause: unknown) {
    super("Firm value comparison is unavailable", { cause });
    this.name = "FirmValueComparisonUnavailable";
  }
}

export class ReadFirmValueComparison {
  constructor(
    private readonly snapshot: UnitOfWork,
    private readonly reader: FirmValueComparisonReader,
  ) {}

  list(): Effect.Effect<FirmValueComparisonList, FirmValueComparisonUnavailable> {
    return this.read((transaction) => this.reader.list(transaction));
  }

  firm(supplierPartyId: bigint): Effect.Effect<FirmValueComparison, FirmValueComparisonUnavailable> {
    return this.read((transaction) => this.reader.firm(transaction, supplierPartyId));
  }

  private read<A>(work: (transaction: TransactionHandle) => Promise<A>): Effect.Effect<A, FirmValueComparisonUnavailable> {
    return Effect.tryPromise({
      try: () => this.snapshot.run(work),
      catch: (cause) => new FirmValueComparisonUnavailable(cause),
    });
  }
}
