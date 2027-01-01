import { describe, expect, test } from "bun:test";

import {
  directSnapshot, MemoryPastNoticeReader, pastAuctionsFrom, pastGroupOf, pastTicketOf, PAST_BASE, PAST_OWN_CELL, type PastAuction,
} from "../../../../../../fixtures/past-splits.fixture";
import { bidsOf, MemoryTicketStore } from "../../../../../../fixtures/ticket-values.fixture";
import type { PastSplitTarget } from "./past-rounds";
import { ComputedPastSplits, type PastSplitQuery } from "./past-splits";

const PARTIES = [71n, 72n, 73n];
const GROUPS = [pastGroupOf(PARTIES)];
const targetOf = (auction: PastAuction, scored: readonly bigint[] = auction.entered): PastSplitTarget =>
  ({ auctionAttemptId: auction.id, baseAmount: PAST_BASE, own: new Map(scored.map((party) => [party, { cell: PAST_OWN_CELL, won: true }])) });

function harness(auctions: PastAuction[] = pastAuctionsFrom("2026-06", 1, 30, PARTIES)) {
  const reader = new MemoryPastNoticeReader(auctions);
  const store = new MemoryTicketStore([]);
  // 72가 이 지역에 가장 많이 넣었다.
  store.bidMonths.push(bidsOf(71n, 10), bidsOf(72n, 100), bidsOf(73n, 30));
  const splits = new ComputedPastSplits(directSnapshot, reader, store);
  const resolve = (overrides: Partial<PastSplitQuery> = {}) =>
    splits.resolve({ groups: GROUPS, scoreBuildId: 811n, targets: auctions.map((auction) => targetOf(auction)), ...overrides });
  return { auctions, reader, store, resolve };
}

describe("지난 공고들의 값 계산", () => {
  test("공고 수와 상관없이 번호, 공고 사실, 목록, 차례 재료를 한 번씩만 읽는다", async () => {
    const { resolve, reader, store, auctions } = harness();
    const splits = await resolve();
    expect(splits.size).toBe(auctions.length);
    // 목록과 차례 재료가 저마다의 공고에 이어졌다.
    for (const split of splits.values()) expect([split!.size, split!.get(72n)!.cell]).toEqual([3, PAST_OWN_CELL]);
    expect(reader.calls).toEqual({ notices: 1, lists: 1 });
    expect(store.pastCalls.tickets).toBe(1);
    expect(store.calls).toMatchObject({ notices: 1, bidMonths: 1 });
  });

  test("번호가 모두 있는 공고는 목록과 차례 재료를 읽지 않는다", async () => {
    const { resolve, reader, store, auctions } = harness(pastAuctionsFrom("2026-06", 1, 1, PARTIES));
    store.tickets.push(...PARTIES.map((party, index) => pastTicketOf(auctions[0]!.id, party, 9961 + index * 15, index + 1)));
    const split = (await resolve()).get(auctions[0]!.id)!;
    expect([...split.values()].map((value) => value.cell)).toEqual([9961, 9976, 9991]);
    expect(reader.calls).toEqual({ notices: 1, lists: 0 });
    expect(store.calls).toMatchObject({ notices: 0, bidMonths: 0 });
  });

  test("값이 한 곳뿐인 공고만 물으면 번호만 읽는다", async () => {
    const { resolve, reader, auctions } = harness(pastAuctionsFrom("2026-06", 1, 5, [72n]));
    const splits = await resolve();
    expect([...splits.values()].map((split) => split!.get(72n)!.won)).toEqual(auctions.map(() => true));
    expect(reader.calls).toEqual({ notices: 0, lists: 0 });
  });

  test("목록이 아직 없는 업체가 섞여 있어도 한 곳만 넣은 공고는 값을 내고, 겹치는 공고만 답이 없다", async () => {
    const together = pastAuctionsFrom("2026-06", 1, 2, PARTIES);
    const alone: PastAuction = { ...together[0]!, id: 5_000n, entered: [72n] };
    const { resolve, reader } = harness([...together, alone]);
    reader.withoutList.add(72n);
    const splits = await resolve();
    for (const { id } of together) expect(splits.get(id)).toBeNull();
    expect(splits.get(alone.id)?.size).toBe(1);
  });

  test("읽은 재생 성적이 없으면 목록을 묻지 않는다", async () => {
    const { resolve, reader } = harness();
    const splits = await resolve({ scoreBuildId: null });
    expect(reader.calls.lists).toBe(0);
    expect([...splits.values()].every((split) => split === null)).toBe(true);
  });

  test("공고 사실을 찾지 못한 공고는 값을 지어내지 않는다", async () => {
    const { resolve } = harness();
    const [missing] = pastAuctionsFrom("2026-07", 1, 1, PARTIES);
    const splits = await resolve({ targets: [targetOf({ ...missing!, id: 8_888n })] });
    expect(splits.get(8_888n)).toBeNull();
  });

  test("오래 걸리는 공고마다 밀린 다른 요청에 차례를 준다", async () => {
    const { resolve, reader, auctions } = harness(pastAuctionsFrom("2026-06", 1, 10, PARTIES));
    const read = reader.notices.bind(reader);
    // 공고 하나의 계산이 한 조각(8ms)보다 오래 걸리게 한다.
    reader.notices = async (snapshot, query) => (await read(snapshot, query)).map((notice) => Object.defineProperty({ ...notice }, "enteredParties", {
      get: () => {
        const until = performance.now() + 10;
        while (performance.now() < until);
        return notice.enteredParties;
      },
    }));
    let resolved = false;
    let turns = 0;
    const otherRequest = () => {
      if (resolved) return;
      turns += 1;
      setImmediate(otherRequest);
    };
    setImmediate(otherRequest);
    await resolve();
    resolved = true;
    expect(turns).toBeGreaterThanOrEqual(auctions.length - 1);
  });

  test("물을 공고가 없으면 읽지 않는다", async () => {
    const { resolve, reader, store } = harness();
    expect((await resolve({ targets: [] })).size).toBe(0);
    expect([reader.calls, store.pastCalls]).toEqual([{ notices: 0, lists: 0 }, { tickets: 0, first: 0 }]);
  });
});
