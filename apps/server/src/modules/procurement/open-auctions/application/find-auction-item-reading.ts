/** @module 책임: 공고 하나가 `include=item-reading`으로 묻는 "글에서 읽어 낸 품목"을 읽고, 의존성 장애를 결함과 나눠 typed 실패로 돌려주는 use case를 소유한다(ADR 0138). */
import { Effect } from "effect";

import { AuctionDependencyUnavailable } from "../../application/find-auction";
import type { AuctionId } from "../../domain/auction-id";
import type { ItemReadingRecord } from "../../shared/item-reading/application/item-reading-record";
import type { AuctionItemReadingReader } from "./auction-item-reading-reader";

export class FindAuctionItemReading {
  constructor(private readonly reader: AuctionItemReadingReader) {}

  /** 읽어 낸 품목이 없으면 null이다. 공고가 있는지는 같은 요청의 공고 조회가 먼저 가렸다. */
  execute(auctionId: AuctionId): Effect.Effect<ItemReadingRecord | null, AuctionDependencyUnavailable> {
    return Effect.tryPromise({
      try: () => this.reader.findItemReading(BigInt(auctionId)),
      catch: (cause) => new AuctionDependencyUnavailable(cause),
    });
  }
}
