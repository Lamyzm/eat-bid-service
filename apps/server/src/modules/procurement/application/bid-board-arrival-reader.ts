/**
 * @module 책임: 넣을 공고의 바뀐 줄 — 보낸 열린 공고 build에 없고 지금 활성 build에 있는, 조건 안의 공고 — 을 읽는 port와 record를 정의한다.
 */
import type { Temporal } from "@eatbid/domain";

import type { OpenAuctionQuery } from "./open-auction-reader";

export interface BidBoardArrivalQuery {
  /** 목록과 같은 열린 공고 조건이다. cursor·limit은 쓰지 않는다. */
  readonly open: Omit<OpenAuctionQuery, "cursor" | "limit">;
  /** 마감 칩 창 끝이다. 목록과 같은 KST 날짜 경계로 자른다. */
  readonly closesBefore: Temporal.Instant;
  readonly sinceBuildId: bigint;
  /** 이보다 많으면 `too-many`다. */
  readonly limit: number;
}

export type BidBoardArrivals =
  | {
    readonly kind: "rows";
    readonly ids: readonly { readonly auctionAttemptId: bigint; readonly arrivedAt: Temporal.Instant | null }[];
    readonly throughBuildId: bigint;
  }
  /** 보낸 build가 회수됐거나(행 없음) 이 mart의 build가 아니거나, 활성 build가 아직 없다. */
  | { readonly kind: "unknown-build" }
  | { readonly kind: "too-many" };

export interface BidBoardArrivalReader {
  listArrivals(query: BidBoardArrivalQuery): Promise<BidBoardArrivals>;
}
