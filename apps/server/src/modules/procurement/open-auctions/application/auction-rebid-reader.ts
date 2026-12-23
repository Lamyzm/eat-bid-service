/** @module 책임: 공고 회차 하나를 잇는 재공고(같은 기관에서 이 회차를 앞 회차로 적은 회차)를 읽는 port와 record를 소유한다(#1245 D7). */

/** 재공고 회차다. 공고번호는 원천이 보인 꼴 그대로이고 관측하지 못했으면 null이다. */
export interface AuctionRebidRecord {
  readonly auctionAttemptId: bigint;
  readonly displayBidNo: string | null;
}

export interface AuctionRebidReader {
  /**
   * 활성 회차 요약에서 이 회차를 앞 회차로 적은(`supersedes_attempt_id`) 같은 기관의 회차다. 여럿이면 먼저 공고한 회차다. 이 회차가 요약에 없거나
   * 잇는 회차가 없으면 null이다 — 재공고 사슬은 원본 관계로만 잇고 공고번호 접미사로 짐작하지 않는다(AGENTS 4).
   */
  findRebid(auctionAttemptId: bigint): Promise<AuctionRebidRecord | null>;
}
