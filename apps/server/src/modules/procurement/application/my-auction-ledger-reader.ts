/**
 * @module 책임: 계정 단위 공고 장부(결과 화면 `내 공고`)가 읽는 사실 — 업체들의 명단 투찰 회차 사실, 확장이 관측한 투찰의 회차 사실, 달 칩
 * 키, 회차 요약 build 사이 바뀐 줄 — 의 port와 record를 정의한다.
 *
 * 회차 하나의 사실은 사업장별·기관별 장부와 같은 SQL 조각(`ledgerRoundsCte`)이 센다 — 같은 공고가 화면마다 다른 값이 되지 않게(#307).
 */
import type { Money, Temporal } from "@eatbid/domain";

import type { TransactionHandle } from "../../../platform/database/unit-of-work";
import type { AuctionLedgerFactRecord, AuctionLedgerWindow } from "./auction-ledger-reader";

/** 확장이 이 사업장의 eaT 투찰 금액을 관측한 회차의 회차 사실이다. 명단에 이 업체 줄이 있는지는 따지지 않는다(use case가 합친다). */
export interface ObservedLedgerRoundRecord {
  readonly registeredBusinessId: bigint;
  readonly round: Omit<AuctionLedgerFactRecord, "supplierPartyId">;
  /** 확장이 이 사업장의 eaT 화면에서 본 넣은 금액(가장 나중 관측)이다. 내 기록이라 이용권과 상관없다(PDR-0038 결정 4). 홈이 읽는다. */
  readonly submittedAmount?: Money | null;
  /**
   * eaT 목록이 보인 참여 수(`BID_CNT`)의 마감 전 마지막 관측과 그 시각이다. 열린 공고 스냅숏(7일 보관)에서 찾고, 없으면 null이다. 우리가 세지
   * 않는다. `withListedBidCount`로 부를 때만 싣는다.
   */
  readonly listedBidCount?: { readonly count: number; readonly observedAt: Temporal.Instant } | null;
}

/**
 * 장부 줄의 열쇠 하나다. 명단 투찰에서 온 것은 업체 id, 확장 관측에서 온 것은 사업장 id만 있다 — 업체를 사업장으로 펴는 일은 계정의 등록
 * 목록을 가진 use case가 한다.
 */
export type LedgerRowKey =
  | { readonly source: "roster"; readonly auctionAttemptId: bigint; readonly supplierPartyId: bigint }
  | { readonly source: "observation"; readonly auctionAttemptId: bigint; readonly registeredBusinessId: bigint };

export interface LedgerMonthKeyRecord {
  /** 개찰 시각의 KST 달(`YYYY-MM`)이다. */
  readonly month: string;
  readonly key: LedgerRowKey;
}

export interface MyLedgerParties {
  readonly supplierPartyIds: readonly bigint[];
  readonly registeredBusinessIds: readonly bigint[];
}

export type MyLedgerArrivals =
  | {
    readonly kind: "rows";
    readonly keys: readonly { readonly key: LedgerRowKey; readonly arrivedAt: Temporal.Instant | null }[];
    readonly throughBuildId: bigint;
  }
  /** 보낸 build가 회수됐거나(행 없음) 회차 요약 build가 아니거나, 활성 build가 아직 없다. */
  | { readonly kind: "unknown-build" }
  | { readonly kind: "too-many" };

/**
 * 회차는 모두 회차 요약(활성 build와 그 뒤 수집, ADR 0140)에서 고르고, 격리된 회차·개찰 시각 없는 회차는 읽지 않는다. 창은 회차 요약의 개찰
 * 시각으로 자른다. 한 읽기 스냅샷에서 부른다 — 달 칩과 표가 다른 시점을 보면 칩 수와 줄 수가 어긋난다.
 */
export interface MyAuctionLedgerReader {
  /** 업체들이 그 회차의 요약 revision 명단에 줄을 낸 회차 × 업체다(사업장별 장부와 같은 "우리 공고" 정의). 낙찰 업체 후보를 함께 읽는다. */
  findRosterFacts(snapshot: TransactionHandle, input: AuctionLedgerWindow & {
    readonly supplierPartyIds: readonly bigint[];
    /** 주면 이 공고들만 읽는다(낙찰 업체 순위의 고른 업체 공고). 빈 목록이면 줄이 없다. */
    readonly auctionAttemptIds?: readonly bigint[];
  }): Promise<readonly AuctionLedgerFactRecord[]>;
  /** 확장이 사업장의 eaT 투찰 금액(넣은 뒤)을 관측한 회차 × 사업장이다. */
  findObservedRounds(snapshot: TransactionHandle, input: AuctionLedgerWindow & {
    readonly registeredBusinessIds: readonly bigint[];
    /** 참이면 회차마다 eaT 목록 참여 수의 마지막 관측을 함께 읽는다. 홈의 개찰 전 줄만 켠다 — 스냅숏을 회차마다 한 번 더 찾는다. */
    readonly withListedBidCount?: boolean;
    /** 주면 이 공고들만 읽는다. 빈 목록이면 줄이 없다. */
    readonly auctionAttemptIds?: readonly bigint[];
  }): Promise<readonly ObservedLedgerRoundRecord[]>;
  /** 달 칩을 셀 열쇠다. 위 두 읽기와 같은 회차 선택 규칙이다. */
  listMonthKeys(snapshot: TransactionHandle, input: AuctionLedgerWindow & MyLedgerParties): Promise<readonly LedgerMonthKeyRecord[]>;
  /**
   * 보낸 회차 요약 build와 지금 활성 build 사이에 회차 상태(요약 revision·명단 유무·낙찰 업체·결과가 보인 시각)가 바뀐 장부 줄 열쇠다.
   * `limit`보다 많으면 `too-many`다.
   */
  listChangedKeys(input: AuctionLedgerWindow & MyLedgerParties & {
    readonly sinceBuildId: bigint;
    readonly limit: number;
  }): Promise<MyLedgerArrivals>;
}
