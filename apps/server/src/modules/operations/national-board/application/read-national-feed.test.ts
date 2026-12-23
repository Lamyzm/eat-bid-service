import { describe, expect, test } from "bun:test";
import { fixedClock, Temporal } from "@eatbid/domain";
import { Effect } from "effect";

import { NOW, noticeFacts, readerOf, resultFacts } from "../testing/national-board-records";
import type { FeedFilter, FeedRecord } from "./national-board-reader";
import { ReadNationalFeed } from "./read-national-feed";

const PAGING = { instants: 2, rowsPerGroup: 3, groupRows: 50 };
const FILTER: FeedFilter = { kind: null, sidoId: 2n, sigunguIds: [2001n] };
const LATE = Temporal.Instant.from("2026-12-24T05:10:12.345678Z");
const EARLY = Temporal.Instant.from("2026-12-24T04:40:00Z");
const PAGE: FeedRecord = {
  total: 9,
  groups: [
    { kind: "notices", arrivedAt: LATE, count: 1, rows: [noticeFacts(3)] },
    { kind: "results", arrivedAt: EARLY, count: 8, rows: [resultFacts(2)] },
  ],
  hasMore: true,
};

const execute = (snapshot: Parameters<typeof readerOf>[0], pick: Parameters<ReadNationalFeed["execute"]>[0]["pick"]) =>
  Effect.runPromise(new ReadNationalFeed(readerOf(snapshot), fixedClock(NOW), PAGING).execute({ filter: FILTER, pick }));

describe("전국 현황판 목록 읽기", () => {
  test("쪽을 읽으면 고른 거름과 쪽 크기를 넘기고, 더 이른 묶음이 있을 때만 이 쪽의 가장 이른 시각을 다음 쪽 자리로 낸다", async () => {
    const asked: unknown[] = [];
    const feedPage = (record: FeedRecord) => async (_window: unknown, filter: FeedFilter, pick: unknown) => {
      asked.push([filter, pick]);
      return record;
    };

    expect((await execute({ feedPage: feedPage(PAGE) }, { kind: "page", before: null })).before).toEqual(EARLY);
    expect((await execute({ feedPage: feedPage({ ...PAGE, hasMore: false }) }, { kind: "page", before: EARLY })).before).toBeNull();
    expect(asked).toEqual([
      [FILTER, { before: null, instants: 2, rowsPerGroup: 3 }],
      [FILTER, { before: EARLY, instants: 2, rowsPerGroup: 3 }],
    ]);
  });

  test("묶음 하나를 이어 읽으면 그 묶음만 읽고 다음 쪽 자리는 내지 않는다", async () => {
    const group = { kind: "results" as const, arrivedAt: EARLY, after: 2n };
    const feed = await execute({
      feedGroup: async (_window, _filter, pick) => {
        expect(pick).toEqual({ ...group, rows: 50 });
        return { total: 9, groups: PAGE.groups.slice(1), hasMore: false };
      },
    }, { kind: "group", group });

    expect(feed.groups).toHaveLength(1);
    expect(feed.before).toBeNull();
  });
});
