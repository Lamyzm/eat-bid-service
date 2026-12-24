/** @module 책임: 공고 회차 하나에서 글로 읽어 낸 품목을 읽는 port를 소유한다(ADR 0138). */
import type { ItemReadingRecord } from "../../shared/item-reading/application/item-reading-record";

export interface AuctionItemReadingReader {
  /**
   * 목록에 떠 있는 공고는 목록과 같은 스냅샷 줄에서, 목록에서 내려간 공고는 활성 회차 요약에서 읽는다. eaT 품목 칸이 이미 다 말했거나 글이 품목을 말하지
   * 않은 회차는 `none`이고, 그 build가 글을 읽지 않았거나 아직 어느 build에도 실리지 않은 회차는 `not-read`다.
   */
  findItemReading(auctionAttemptId: bigint): Promise<ItemReadingRecord>;
}
