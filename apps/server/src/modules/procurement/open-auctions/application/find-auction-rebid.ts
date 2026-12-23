/** @module 책임: 공고 상세 머리가 묻는 "이 회차를 잇는 재공고"를 읽고, 의존성 장애를 결함과 나눠 typed 실패로 돌려주는 use case를 소유한다(#1245 D7). */
import { Effect } from "effect";

import { AuctionDependencyUnavailable } from "../../application/find-auction";
import type { AuctionId } from "../../domain/auction-id";
import type { AuctionRebidReader, AuctionRebidRecord } from "./auction-rebid-reader";

export class FindAuctionRebid {
  constructor(private readonly reader: AuctionRebidReader) {}

  /** 재공고가 없으면 null이다. 공고가 있는지는 같은 요청의 공고 조회가 먼저 가렸다. */
  execute(auctionId: AuctionId): Effect.Effect<AuctionRebidRecord | null, AuctionDependencyUnavailable> {
    return Effect.tryPromise({
      try: () => this.reader.findRebid(BigInt(auctionId)),
      catch: (cause) => new AuctionDependencyUnavailable(cause),
    });
  }
}
