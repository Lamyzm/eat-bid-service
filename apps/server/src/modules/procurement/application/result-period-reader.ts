/**
 * @module 책임: 결과 기간 집계가 읽는 사실 — 업체들의 명단 투찰 회차마다의 결과 판정 재료(회차 결과·업체 투찰) — 의 port와 record를 정의한다.
 *
 * 회차 선택(활성 회차 요약 revision 명단·격리·개찰 시각)과 판정 재료는 결과 장부(`MyAuctionLedgerReader.findRosterFacts`)와 같다. 다른 점은
 * 화면 칸(기관 이름·공고 제목·명단 줄 수·낙찰 업체)을 읽지 않는 것뿐이다 — 2017년 12월부터 100여 달을 세는 읽기라 화면 칸까지 읽으면 첫 접속
 * 예산(ADR 0129 결정 7)을 넘는다.
 */
import type { TransactionHandle } from "../../../platform/database/unit-of-work";
import type { AuctionLedgerFactRecord, AuctionLedgerWindow } from "./auction-ledger-reader";
import type { LedgerResultFacts } from "./auction-ledger-row";

/** 회차 하나 × 업체 하나의 결과 판정 재료다. 판정은 장부 줄과 같은 `ledgerResultOf`가 한다. */
export type LedgerResultFactRecord = LedgerResultFacts & Pick<AuctionLedgerFactRecord, "auctionAttemptId" | "openedAt">;

export interface ResultPeriodReader {
  /**
   * 업체들이 그 회차의 요약 revision 명단에 줄을 낸 회차 × 업체다(결과 장부와 같은 "우리 공고" 정의). 한 읽기 스냅샷에서 부른다 — 확장 관측 줄과
   * 다른 시점을 보면 같은 (공고, 사업장)이 두 번 서거나 빠진다.
   */
  findRosterResultFacts(snapshot: TransactionHandle, input: AuctionLedgerWindow & {
    readonly supplierPartyIds: readonly bigint[];
  }): Promise<readonly LedgerResultFactRecord[]>;
}
