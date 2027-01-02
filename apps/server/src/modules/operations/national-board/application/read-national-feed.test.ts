import { describe, expect, test } from "bun:test";
import { fixedClock, Temporal } from "@eatbid/domain";
import { Effect } from "effect";

import { kstDate, kstDayAfter, kstDayStart } from "../../../procurement/domain/kst-day";
import type { IntakeTodayWindow } from "../../application/intake-today-reader";
import { NOW, noticeFacts, readerOf, resultFacts, sido, TODAY_START } from "../testing/national-board-records";
import type { FeedFilter, FeedRecord } from "./national-board-reader";
import { ReadNationalFeed } from "./read-national-feed";

const PAGING = { instants: 2, rowsPerGroup: 3, groupRows: 50 };
const FILTER: FeedFilter = { kind: null, sidoId: 2n, sigunguIds: [2001n] };
const LATE = Temporal.Instant.from("2026-12-24T05:10:12.345678Z");
const EARLY = Temporal.Instant.from("2026-12-24T04:40:00Z");
const YESTERDAY = Temporal.Instant.from("2026-12-23T06:00:00Z");
const NO_MORE: FeedRecord = { total: 0, groups: [], hasMore: false };
const PAGE: FeedRecord = {
  total: 9,
  groups: [
    { kind: "notices", arrivedAt: LATE, count: 1, rows: [noticeFacts(3)] },
    { kind: "results", arrivedAt: EARLY, count: 8, rows: [resultFacts(2)] },
  ],
  hasMore: true,
};

const execute = (snapshot: Parameters<typeof readerOf>[0], pick: Parameters<ReadNationalFeed["execute"]>[0]["pick"], filter: FeedFilter = FILTER) =>
  Effect.runPromise(new ReadNationalFeed(readerOf({ regionCodes: async () => [], ...snapshot }), fixedClock(NOW), PAGING).execute({ filter, pick }));

describe("전국 현황판 목록 읽기", () => {
  test("쪽을 읽으면 고른 거름과 쪽 크기를 넘기고, 더 이른 묶음이 있을 때만 이 쪽의 가장 이른 시각을 다음 쪽 자리로 낸다", async () => {
    const asked: unknown[] = [];
    const feedPage = (record: FeedRecord) => async (_window: unknown, filter: FeedFilter, pick: unknown) => {
      asked.push([filter, pick]);
      return record;
    };

    const latestArrival = async () => LATE;
    expect((await execute({ latestArrival, feedPage: feedPage(PAGE) }, { kind: "page", before: null })).before).toEqual(EARLY);
    expect((await execute({ feedPage: feedPage({ ...PAGE, hasMore: false }) }, { kind: "page", before: EARLY })).before).toBeNull();
    expect(asked).toEqual([
      [FILTER, { before: null, instants: 2, rowsPerGroup: 3 }],
      [FILTER, { before: EARLY, instants: 2, rowsPerGroup: 3 }],
    ]);
  });

  test("통합 코드를 거르면 지도에서 그 수에 더해진 통합 전 코드의 소식도 함께 읽는다", async () => {
    const asked: unknown[] = [];
    await execute({
      regionCodes: async () => [
        sido(5, "광주", "gwangju", []),
        sido(13, "전남", "south-jeolla", []),
        sido(18, "전남광주", ["gwangju", "south-jeolla"], []),
      ],
      latestArrival: async () => LATE,
      feedPage: async (_window, filter) => { asked.push(filter); return NO_MORE; },
    }, { kind: "page", before: null }, { kind: null, sidoId: 18n, sigunguIds: null });

    expect(asked).toEqual([{ kind: null, sidoId: 18n, sigunguIds: null, foldedSidoIds: [5n, 13n] }]);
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

  test("오늘 들어온 소식이 없으면 7일 안에서 가장 최근에 들어온 날의 목록을 읽고, 기준 날짜는 오늘 그대로다", async () => {
    const listed = async (arrival: Temporal.Instant | null) => {
      const read: IntakeTodayWindow[] = [];
      const feed = await execute({
        latestArrival: async (from, until) => {
          expect([from, until]).toEqual([TODAY_START.subtract({ hours: 24 * 7 }), TODAY_START.add({ hours: 24 })]);
          return arrival;
        },
        feedPage: async (window) => { read.push(window); return NO_MORE; },
      }, { kind: "page", before: null });
      expect([feed.day, feed.window.from]).toEqual([kstDate("2026-12-24"), TODAY_START]);
      expect(read.map((window) => [window.from, window.until, window.asOf])).toEqual([
        [kstDayStart(feed.listedDay), kstDayAfter(feed.listedDay), NOW],
      ]);
      return feed.listedDay;
    };

    expect(await listed(LATE)).toBe(kstDate("2026-12-24"));
    expect(await listed(YESTERDAY)).toBe(kstDate("2026-12-23"));
    expect(await listed(null)).toBe(kstDate("2026-12-24"));
  });

  test("이어 읽을 때는 최근 소식을 다시 찾지 않고 이어 읽는 묶음이 들어온 날을 읽는다. 자정을 넘긴 화면을 위해 8일까지 받고, 더 앞선 시각이면 오늘을 읽는다", async () => {
    const page = (before: Temporal.Instant) => execute({ feedPage: async () => NO_MORE }, { kind: "page", before });
    expect((await page(YESTERDAY)).listedDay).toBe(kstDate("2026-12-23"));
    expect((await page(TODAY_START.subtract({ hours: 24 * 8 }))).listedDay).toBe(kstDate("2026-12-16"));
    expect((await page(TODAY_START.subtract({ hours: 24 * 8, seconds: 1 }))).listedDay).toBe(kstDate("2026-12-24"));

    const group = { kind: "results" as const, arrivedAt: YESTERDAY, after: null };
    expect((await execute({ feedGroup: async () => NO_MORE }, { kind: "group", group })).listedDay).toBe(kstDate("2026-12-23"));
  });
});
