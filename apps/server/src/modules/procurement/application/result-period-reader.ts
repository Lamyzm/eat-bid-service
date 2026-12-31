/**
 * @module 책임: 결과 기간 집계가 읽는 사실 — 업체들의 명단 투찰 회차마다의 결과 판정 재료(회차 결과·업체 투찰) — 의 port와 record를 정의한다.
 *
 * 회차 선택(활성 회차 요약 revision 명단·격리·개찰 시각)과 판정 재료는 결과 장부(`MyAuctionLedgerReader.findRosterFacts`)와 같다. 다른 점은
 * 화면 칸(기관 이름·공고 제목·명단 줄 수·낙찰 업체)을 읽지 않는 것뿐이다 — 2017년 12월부터 100여 달을 세는 읽기라 화면 칸까지 읽으면 첫 접속
 * 예산(ADR 0129 결정 7)을 넘는다.
 */
import type { TransactionHandle } from "../../../platform/database/unit-of-work";
import type { LongComputation } from "../../../platform/event-loop/long-computation";
import type { AuctionLedgerFactRecord, AuctionLedgerWindow } from "./auction-ledger-reader";
import type { LedgerResultFacts } from "./auction-ledger-row";

/**
 * 회차 하나 × 업체 하나의 결과 판정 재료다. 판정은 장부 줄과 같은 `ledgerResultOf`가 한다.
 *
 * `winnerPartyId`는 `withWinner`로 부를 때만 싣는 낙찰 업체 후보다 — 장부의 `winnerParty`와 같은 규칙(관측된 결정, 없으면 하한 위 최저가 한
 * 업체일 때)이고 이름은 읽지 않는다. 결과가 낙찰일 때만 낙찰 업체로 쓰는 일은 부르는 쪽이 한다(`roundWinnerOf`).
 */
export type LedgerResultFactRecord = LedgerResultFacts & Pick<AuctionLedgerFactRecord, "auctionAttemptId" | "openedAt"> & {
  readonly winnerPartyId?: bigint | null;
};

export interface ResultPeriodReader {
  /**
   * 업체들이 그 회차의 요약 revision 명단에 줄을 낸 회차 × 업체다(결과 장부와 같은 "우리 공고" 정의). 한 읽기 스냅샷에서 부른다 — 확장 관측 줄과
   * 다른 시점을 보면 같은 (공고, 사업장)이 두 번 서거나 빠진다.
   */
  findRosterResultFacts(snapshot: TransactionHandle, input: AuctionLedgerWindow & {
    readonly supplierPartyIds: readonly bigint[];
    /** 참이면 낙찰 업체 후보를 함께 읽는다. 결정이 없는 회차의 명단을 한 번 더 찾으므로 낙찰 업체 순위만 켠다. */
    readonly withWinner?: boolean;
    /** 있으면 이 공고만 읽는다. */
    readonly auctionAttemptIds?: readonly bigint[];
  }, work: LongComputation): Promise<readonly LedgerResultFactRecord[]>;
}
