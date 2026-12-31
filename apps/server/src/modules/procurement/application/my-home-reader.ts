/**
 * @module 책임: 홈 집계가 읽는 줄 사실 — 업체들의 명단 투찰 회차마다의 결과 판정 재료에 화면 칸(기관·제목)·개찰 순위·결과가 처음 실린 시각을
 * 더한 것 — 의 port와 record를 정의한다(#1178).
 *
 * 결과 판정 재료와 회차 선택은 결과 기간 집계(`ResultPeriodReader`)와 같다 — 같은 공고가 홈과 결과 화면에서 다른 결과 말이 되지 않게 한다.
 * 장부 SQL(`MyAuctionLedgerReader.findRosterFacts`)을 쓰지 않는 까닭은 회차마다 명단 전체를 훑기 때문이다. 홈은 증거 기간 넉 달과 이번 달을
 * 한 번에 읽으므로 그 훑기가 첫 접속 예산(ADR 0129 결정 7)을 잡아먹는다.
 */
import type { Temporal } from "@eatbid/domain";

import type { TransactionHandle } from "../../../platform/database/unit-of-work";
import type { MyHomeSidoTally } from "../home/application/home-region";
import type { AuctionLedgerWindow } from "./auction-ledger-reader";
import type { LedgerResultFactRecord } from "./result-period-reader";

/** 회차 하나 × 업체 하나의 홈 줄 사실이다. 판정은 장부 줄과 같은 `ledgerResultOf`가 한다. */
export type MyHomeRosterFactRecord = LedgerResultFactRecord & {
  readonly organizationId: bigint;
  readonly organizationLabel: string | null;
  readonly title: string | null;
  /** 공고가 적은 품목 라벨 관측이다(`mart.org_round_summary.item_label`). 코드가 아니다. */
  readonly itemLabel: string | null;
  /** eaT 낙찰 결정의 업체와 그 관측 라벨이다. 결정을 아직 관측하지 못했으면 null이다. 우리 고객인지는 싣지 않는다(PDR-0020 결정 2). */
  readonly winner: { readonly supplierPartyId: bigint; readonly label: string | null } | null;
  /** 그 요약 revision의 정규화 명단 줄 수다. 명단을 관측하지 못했으면 null이다. */
  readonly rosterSize: number | null;
  /** eaT가 매긴 개찰 순위(RNK) 중 이 업체의 가장 앞 순위다. 원천이 순위를 주지 않았으면 null이다. 순위는 우리가 세지 않는다. */
  readonly ownRank: number | null;
  /** 이 회차의 결과가 화면에 처음 보인 시각이다 — 명단을 처음 실은 정기 수집의 발행이 끝난 시각(회차 요약의 `result_visible_at`, ADR 0140). 모르면 null이다. */
  readonly resultVisibleAt: Temporal.Instant | null;
};

export interface MyHomeReader {
  /**
   * 업체들이 그 회차의 요약 revision 명단에 줄을 낸 회차 × 업체다. 한 읽기 스냅샷에서 부른다 — 확장 관측 줄과 다른 시점을 보면 같은
   * (공고, 사업장)이 두 번 서거나 빠진다.
   */
  findRosterFacts(snapshot: TransactionHandle, input: AuctionLedgerWindow & {
    readonly supplierPartyIds: readonly bigint[];
  }): Promise<readonly MyHomeRosterFactRecord[]>;
  /**
   * 업체들이 창 안에서 넣은 공고가 가장 많은 공고지역(학교 소재지) 시도다. 참가제한지역이 아니다(AGENTS 6). 시도를 읽은 공고가 하나도 없으면
   * null이다 — 다른 지역으로 메우지 않는다(AGENTS 3).
   */
  findTopSido(snapshot: TransactionHandle, input: AuctionLedgerWindow & {
    readonly supplierPartyIds: readonly bigint[];
  }): Promise<MyHomeSidoTally | null>;
  /** 공고마다 최신 개정본의 마감 시각이다. 마감 시각을 관측하지 못한 공고는 없다(#1546). */
  findClosings(snapshot: TransactionHandle, auctionAttemptIds: readonly bigint[]): Promise<ReadonlyMap<bigint, Temporal.Instant>>;
}
