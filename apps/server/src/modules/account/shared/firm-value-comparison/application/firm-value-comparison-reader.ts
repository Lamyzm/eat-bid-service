/**
 * @module 책임: 지금 발행의 업체 값 비교를 목록과 업체 하나로 읽는 port와 그 record 형태를 소유한다(ADR 0162). 운영자 화면과 링크로 여는 투찰 기록이 같은
 * 발행을 읽는다.
 */
import type { CanonicalDecimal, Temporal } from "@eatbid/domain";

import type { TransactionHandle } from "../../../../../platform/database/unit-of-work";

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
