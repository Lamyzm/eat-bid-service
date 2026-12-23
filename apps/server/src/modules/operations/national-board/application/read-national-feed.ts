/**
 * @module 책임: 오늘 새 공고와 결과를 받은 시각으로 묶어 늦은 묶음부터 한 쪽, 또는 묶음 하나의 나머지를 읽는 use case다(#1182).
 */
import type { Clock, Temporal } from "@eatbid/domain";
import type { Effect } from "effect";

import type { FeedFilter, FeedGroupPick, FeedPagePick, FeedRecord, NationalBoardReader } from "./national-board-reader";
import { nationalDay, readNational, type NationalBasis, type NationalBoardUnavailable } from "./national-day";

/** 쪽을 이어 읽거나(`before`가 null이면 첫 쪽) 묶음 하나를 이어 읽는다. */
export type NationalFeedPick =
  | { readonly kind: "page"; readonly before: Temporal.Instant | null }
  | { readonly kind: "group"; readonly group: Pick<FeedGroupPick, "kind" | "arrivedAt" | "after"> };

export interface NationalFeedInput {
  readonly filter: FeedFilter;
  readonly pick: NationalFeedPick;
}

export interface NationalFeed extends Omit<FeedRecord, "hasMore">, NationalBasis {
  /** 다음 쪽을 읽을 시각이다. 이 쪽에서 가장 이른 묶음의 시각이고, 더 없거나 묶음 하나를 읽었으면 null이다. */
  readonly before: Temporal.Instant | null;
}

/** 공개 계약의 쪽 크기 셋이다. 응답 schema의 상한과 어긋나지 않게 module이 계약 상수를 넘긴다. */
export interface NationalFeedPaging extends Omit<FeedPagePick, "before"> {
  readonly groupRows: number;
}

export class ReadNationalFeed {
  constructor(
    private readonly reader: NationalBoardReader,
    private readonly clock: Clock,
    private readonly paging: NationalFeedPaging,
  ) {}

  execute({ filter, pick }: NationalFeedInput): Effect.Effect<NationalFeed, NationalBoardUnavailable> {
    const { day, window } = nationalDay(this.clock);
    const { instants, rowsPerGroup, groupRows } = this.paging;
    return readNational(() => this.reader.inSnapshot(async (snapshot) => {
      const feed = pick.kind === "page"
        ? await snapshot.feedPage(window, filter, { before: pick.before, instants, rowsPerGroup })
        : await snapshot.feedGroup(window, filter, { ...pick.group, rows: groupRows });
      return {
        day,
        window,
        builds: snapshot.builds,
        total: feed.total,
        groups: feed.groups,
        before: feed.hasMore ? feed.groups.at(-1)?.arrivedAt ?? null : null,
      };
    }));
  }
}
