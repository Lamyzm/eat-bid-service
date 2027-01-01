/**
 * @module 책임: 결과 공고 목록의 찾기가 읽는 공고 이름 칸(기관 이름·공고 제목·공고번호·품목)의 port와 record를 정의한다(#1244).
 *
 * 찾기는 기간 전체(2017년 12월부터)의 공고 이름을 본다. 장부 사실 읽기는 회차마다 명단을 훑어 그 규모에서 분석 등급 예산(추정 100만 행)을
 * 넘으므로, 이름만 회차 요약에서 따로 읽는다. 줄의 다른 값(하한·낙찰·내 값)은 쪽에 든 공고만 장부 사실로 읽는다.
 */
import type { TransactionHandle } from "../../../../platform/database/unit-of-work";
import type { LongComputation } from "../../../../platform/event-loop/long-computation";

export interface ResultAuctionLabelRecord {
  readonly organizationLabel: string | null;
  readonly title: string | null;
  readonly displayBidNo: string | null;
  readonly itemLabel: string | null;
}

export interface ResultAuctionLabelReader {
  /** 활성 회차 요약의 그 회차 이름 칸이다. 격리됐거나 요약에 없는 회차는 열쇠가 없다. 셈 칸과 같은 스냅샷에서 부른다. */
  findLabels(snapshot: TransactionHandle, auctionAttemptIds: readonly bigint[], work: LongComputation): Promise<ReadonlyMap<bigint, ResultAuctionLabelRecord>>;
}
