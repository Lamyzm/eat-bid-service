/**
 * @module 책임: 같은 공고에 함께 넣은 고객(admin-ia README §5.2, spec §3)을 세는 port를 선언한다 — 사업장마다 지난 12개 달 공고 집합을 만들고
 * 다른 고객 사업장과의 교집합을 센다(ADR 0094 결정 5, #707).
 *
 * 집합 규칙(투찰 → 넣을 지역 → 셀 수 없음)과 세지 않는 쌍(같은 고객·같은 업체)은 SQL 안에서 끝난다. 쓰는 쪽(할 일·고객 화면·자리 화면 #762)이
 * 규칙을 다시 짓지 않게 한다 — 두 곳에 살면 같은 업체 쌍을 화면마다 다르게 센다.
 */
import type { Temporal } from "@eatbid/domain";

import type { AuctionLedgerWindow } from "./auction-ledger-reader";

export type SharedBasisRecord = "bids" | "areas";

/**
 * 세는 대상이 된 살아 있는 사업장 하나와 그 공고 집합이다. 투찰이 있으면 `bids`, 투찰이 없고 넣을 지역을 정했으면 창 안에 맞는 공고가 0건이어도
 * `areas`다. 둘 다 없을 때만 `basis`가 null이고 수는 0이다 — null(셀 수 없음)과 `attemptCount` 0(셌는데 없음)은 다른 사실이다(ADR 0094 결정 5).
 */
export interface SharedBusinessRecord {
  readonly registeredBusinessId: bigint;
  readonly workspaceId: bigint;
  readonly businessNumber: string;
  /** 사업자번호가 업체 하나로 이어졌을 때만 있다. 둘이거나 못 찾았으면 null이다. */
  readonly supplierPartyId: bigint | null;
  readonly label: string | null;
  readonly basis: SharedBasisRecord | null;
  readonly attemptCount: number;
}

/** 대상 사업장과 상대 사업장이 함께 넣은 공고 수와 마지막으로 함께 넣은 개찰 시각이다. 0건 쌍은 오지 않는다. */
export interface SharedPairRecord {
  readonly targetBusinessId: bigint;
  readonly counterpartBusinessId: bigint;
  readonly sharedCount: number;
  readonly lastSharedAt: Temporal.Instant;
}

export interface SharedComparisonRecord {
  /** 대상과 상대 계정의 살아 있는 사업장 전부다. 계정·등록 순이다. */
  readonly businesses: readonly SharedBusinessRecord[];
  readonly pairs: readonly SharedPairRecord[];
}

/**
 * 업체 한 곳과 상대 계정 사업장의 쌍이다. 업체 쪽 집합은 늘 그 업체의 투찰이다(업체에는 넣을 지역이 없다). 같은 업체인 상대 사업장은 세지 않는다.
 */
export interface SharedFirmComparisonRecord {
  readonly attemptCount: number;
  /** 상대 계정의 살아 있는 사업장 전부다. 계정·등록 순이다. */
  readonly businesses: readonly SharedBusinessRecord[];
  readonly pairs: readonly Omit<SharedPairRecord, "targetBusinessId">[];
}

export interface SharedAttemptRecord {
  readonly auctionAttemptId: bigint;
  readonly openedAt: Temporal.Instant;
  readonly organizationLabel: string | null;
  readonly displayBidNo: string | null;
  readonly title: string | null;
}

export interface SharedCustomerReader {
  /**
   * `targetWorkspaceIds`의 사업장마다 `counterpartWorkspaceIds`의 사업장과 함께 넣은 공고를 센다. 같은 계정끼리, 같은 업체(업체 번호나
   * 사업자번호가 같음)끼리는 세지 않는다. 두 목록에 같은 계정이 있어도 된다 — 새 고객끼리도 서로 상대다.
   *
   * 공개 모양(자리 화면 #762도 이 모양을 그대로 쓴다): 입력은 대상 계정들·상대 계정 집합·창(`asOf`까지 12개 달)이고, 출력은 쌍마다
   * 함께 넣은 수·마지막으로 함께 넣은 개찰 시각, 사업장마다 공고 집합 수(두 분모)·기준(`bids`·`areas`·셀 수 없음 null)이다.
   */
  compare(input: {
    readonly targetWorkspaceIds: readonly bigint[];
    readonly counterpartWorkspaceIds: readonly bigint[];
    readonly window: AuctionLedgerWindow;
  }): Promise<SharedComparisonRecord>;
  /** 업체 하나를 대상으로 `compare`와 같은 규칙으로 센다. 업체가 없으면 null이다. 업체의 우리 고객은 부르는 쪽이 상대에서 뺀다. */
  compareFirm(input: {
    readonly supplierPartyId: bigint;
    readonly counterpartWorkspaceIds: readonly bigint[];
    readonly window: AuctionLedgerWindow;
  }): Promise<SharedFirmComparisonRecord | null>;
  /** 업체 하나와 상대 계정 사업장들이 함께 넣은 공고다. `attempts`와 같은 순서·상한이다. */
  firmAttempts(input: {
    readonly supplierPartyId: bigint;
    readonly counterpartWorkspaceId: bigint;
    readonly window: AuctionLedgerWindow;
    readonly limit: number;
  }): Promise<{ readonly total: number; readonly rows: readonly SharedAttemptRecord[] }>;
  /** 대상 사업장과 상대 계정 사업장들이 함께 넣은 공고다. 개찰 최근 순으로 `limit`까지이고 `total`은 전체 수다. */
  attempts(input: {
    readonly registeredBusinessId: bigint;
    readonly counterpartWorkspaceId: bigint;
    readonly window: AuctionLedgerWindow;
    readonly limit: number;
  }): Promise<{ readonly total: number; readonly rows: readonly SharedAttemptRecord[] }>;
}
