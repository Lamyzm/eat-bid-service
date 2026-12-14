/**
 * @module 책임: 넣을 공고의 바뀐 줄(보낸 build에 없고 지금 활성 build에 있는 조건 안 공고의 id와 처음 보인 시각)을 읽어 `rows`/`reload`로 내는
 * use case를 소유한다(02-live-intake §2.3, 03-work §3.2 ③).
 *
 * 값 칸은 싣지 않는다. 값은 화면 장부를 남기는 목록 읽기(`ids=`)로만 나간다 — 이 읽기가 값을 내면 장부 밖으로 새는 길이 하나 더 생긴다.
 */
import type { Clock, Temporal } from "@eatbid/domain";
import { Effect } from "effect";

import type { ResolvedPrincipal } from "../../../platform/auth/principal-reader";
import type { BidBoardArrivalReader } from "./bid-board-arrival-reader";
import { BidBoardBusinessNotOwned, resolveBidBoardScope, type BidBoardConditions } from "./bid-board-scope";
import type { BusinessAreaReader } from "./business-area-reader";
import { ProcurementDependencyUnavailable } from "./failures";
import { businessAreaWindowOf } from "./get-my-bid-board";
import { boardQuery, dueClosesBefore } from "./open-board-listing";

/** 한 번에 돌려주는 바뀐 줄의 상한이다. 공개 계약 `maxBidBoardArrivals`와 같다. 넘으면 다시 읽기다. */
const MAX_ARRIVALS = 100;

export type MyBidBoardArrivalsRecord =
  | {
    readonly kind: "rows";
    readonly ids: readonly { readonly auctionAttemptId: bigint; readonly arrivedAt: Temporal.Instant | null }[];
    readonly throughBuildId: bigint;
    readonly asOf: Temporal.Instant;
  }
  | { readonly kind: "reload"; readonly asOf: Temporal.Instant };

export class ListMyBidBoardArrivals {
  constructor(
    private readonly reader: BidBoardArrivalReader,
    private readonly businessAreas: BusinessAreaReader,
    private readonly clock: Clock,
  ) {}

  execute(input: {
    readonly principal: ResolvedPrincipal;
    readonly conditions: BidBoardConditions;
    readonly sinceBuildId: bigint;
  }): Effect.Effect<MyBidBoardArrivalsRecord, ProcurementDependencyUnavailable | BidBoardBusinessNotOwned> {
    return Effect.tryPromise({
      try: () => this.read(input.principal, input.conditions, input.sinceBuildId),
      catch: (cause) => cause instanceof BidBoardBusinessNotOwned ? cause : new ProcurementDependencyUnavailable(cause),
    });
  }

  private async read(principal: ResolvedPrincipal, conditions: BidBoardConditions, sinceBuildId: bigint): Promise<MyBidBoardArrivalsRecord> {
    const asOf = this.clock.now();
    const all = await this.businessAreas.read(principal.workspace.workspaceId, businessAreaWindowOf(asOf));
    const scope = resolveBidBoardScope(all, conditions);
    const closesBefore = dueClosesBefore(asOf, conditions.due ?? "30d");
    const arrivals = await this.reader.listArrivals({
      // 지역이 비어도 reader에 그대로 넘긴다 — 그때 reader는 줄 없이 활성 build만 돌려준다(목록이 빈 것과 같은 뜻).
      open: boardQuery(asOf, closesBefore, scope.codeValueIds, {
        itemAtoms: conditions.itemAtoms,
        includeUnknownItem: conditions.includeUnknownItem,
        searchText: conditions.searchText,
      }),
      closesBefore,
      sinceBuildId,
      limit: MAX_ARRIVALS,
    });
    // 비교할 수 없거나 너무 많으면 다시 읽기다. 화면은 목록을 갈아엎지 않고 사용자가 누를 때 읽는다.
    if (arrivals.kind !== "rows") return { kind: "reload", asOf };
    return { kind: "rows", ids: arrivals.ids, throughBuildId: arrivals.throughBuildId, asOf };
  }
}
