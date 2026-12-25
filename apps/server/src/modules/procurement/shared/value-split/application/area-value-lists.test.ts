import { describe, expect, test } from "bun:test";
import { fixedClock, Temporal, type Clock } from "@eatbid/domain";

import type { UnitOfWork } from "../../../../../platform/database/unit-of-work";
import { AREA_VALUE_LIST, type AreaNotice, type ListArea } from "../domain/area-value-list";
import type { DatedMarketRound } from "../domain/split-gain";
import { AreaValueLists, type AreaListReader } from "./area-value-lists";

const NOW = Temporal.Instant.from("2026-12-25T03:00:00Z");
const SNAPSHOT: UnitOfWork = { run: (work) => work({} as never) } as UnitOfWork;
const NORTH: ListArea = { areaId: 11n, sidoId: 10n };
const SOUTH: ListArea = { areaId: 21n, sidoId: 20n };
/** 목록을 물을 새 공고의 지역이다. 777번은 지역을 관측하지 못했다. */
const AREAS: ReadonlyMap<bigint, ListArea> = new Map([[900n, NORTH], [901n, SOUTH]]);
const COUNT = AREA_VALUE_LIST.minimumNotices + 10;

/** 북쪽은 경쟁 투찰이 높고 남쪽은 낮은, 지어낸 두 지역이다. */
function reader(overrides: Partial<AreaListReader> = {}) {
  const calls = { notices: [] as string[], rounds: [] as number[] };
  const notices: AreaNotice[] = Array.from({ length: COUNT * 2 }, (_, index) => ({ auctionAttemptId: BigInt(index + 1), area: index < COUNT ? NORTH : SOUTH }));
  const source: AreaListReader = {
    notices: async (_snapshot, window) => {
      calls.notices.push(`${window.openedFrom}~${window.openedBefore}`);
      return notices;
    },
    rounds: async (_snapshot, { auctionAttemptIds }) => {
      calls.rounds.push(auctionAttemptIds.length);
      return auctionAttemptIds.map((auctionAttemptId): DatedMarketRound => {
        const low = auctionAttemptId <= BigInt(COUNT) ? 1.001 : 0.985;
        const step = Number(auctionAttemptId % 7n) / 2000;
        return { auctionAttemptId, openedMonthKst: "2026-10", competitorRatios: [low + step, low + step + 0.004].map((ratio) => String(ratio) as never) };
      });
    },
    areasOf: async (_snapshot, ids) => new Map([...AREAS].filter(([id]) => ids.includes(id))),
    ...overrides,
  };
  return { source, calls };
}

describe("지역마다 만들어 두는 값 목록", () => {
  test("직전 석 달 공고로 지역마다 서로 다른 값 목록을 만든다", async () => {
    const { source, calls } = reader();
    const lists = new AreaValueLists(SNAPSHOT, source, fixedClock(NOW));
    const [north, south] = [await lists.listFor(900n), await lists.listFor(901n)];
    expect(calls.notices).toEqual(["2026-08-31T15:00:00Z~2026-11-30T15:00:00Z"]);
    expect(north).toMatchObject({ basisPeriod: "2026-09~2026-11", noticeCount: COUNT });
    expect(north.cells).toHaveLength(AREA_VALUE_LIST.length);
    expect(new Set(north.cells).size).toBe(AREA_VALUE_LIST.length);
    expect(north.cells).not.toEqual(south.cells);
  });

  test("같은 달에 다시 물으면 다시 읽지 않는다", async () => {
    const { source, calls } = reader();
    const lists = new AreaValueLists(SNAPSHOT, source, fixedClock(NOW));
    const [first, second] = await Promise.all([lists.listFor(900n), lists.listFor(900n)]);
    expect(await lists.listFor(900n)).toEqual(first);
    expect(second).toEqual(first);
    expect(calls).toEqual({ notices: [expect.any(String)] as string[], rounds: [COUNT] });
  });

  test("달이 바뀌면 새 석 달로 다시 만든다", async () => {
    const { source, calls } = reader();
    let now = NOW;
    const clock: Clock = { ...fixedClock(NOW), now: () => now };
    const lists = new AreaValueLists(SNAPSHOT, source, clock);
    await lists.listFor(900n);
    now = Temporal.Instant.from("2026-12-31T15:00:00Z");
    await lists.listFor(900n);
    expect(calls.notices).toEqual(["2026-08-31T15:00:00Z~2026-11-30T15:00:00Z", "2026-09-30T15:00:00Z~2026-12-31T15:00:00Z"]);
  });

  test("지역을 모르는 공고에는 전국 목록을 준다", async () => {
    const { source, calls } = reader();
    const list = await new AreaValueLists(SNAPSHOT, source, fixedClock(NOW)).listFor(777n);
    expect(list.cells.length).toBeGreaterThan(0);
    expect(calls.rounds).toEqual([COUNT * 2]);
  });

  test("읽지 못한 목록을 남겨 두지 않아 다음 물음이 다시 읽는다", async () => {
    let failed = false;
    const base = reader();
    const { source } = reader({
      rounds: async (snapshot, query) => {
        if (!failed) { failed = true; throw new Error("끊김"); }
        return base.source.rounds(snapshot, query);
      },
    });
    const lists = new AreaValueLists(SNAPSHOT, source, fixedClock(NOW));
    await expect(lists.listFor(900n)).rejects.toThrow("끊김");
    expect((await lists.listFor(900n)).cells).toHaveLength(AREA_VALUE_LIST.length);
  });

  test("미리 만들다 한 지역이 실패해도 나머지 지역의 목록을 만든다", async () => {
    let failed = false;
    const base = reader();
    const { source } = reader({
      rounds: async (snapshot, query) => {
        if (!failed) { failed = true; throw new Error("끊김"); }
        return base.source.rounds(snapshot, query);
      },
    });
    const failures: unknown[] = [];
    await new AreaValueLists(SNAPSHOT, source, fixedClock(NOW)).warm(() => false, (error) => failures.push(error));
    expect(failures).toHaveLength(1);
    expect(base.calls.rounds).toHaveLength(2);
  });

  test("미리 만들면 그 뒤의 물음은 공고의 지역만 읽는다", async () => {
    const { source, calls } = reader();
    const lists = new AreaValueLists(SNAPSHOT, source, fixedClock(NOW));
    await lists.warm(() => false, (error) => { throw error; });
    const before = calls.rounds.length;
    for (const notice of [900n, 901n, 777n]) await lists.listFor(notice);
    expect(before).toBe(3);
    expect(calls.rounds).toHaveLength(before);
  });
});
