import { describe, expect, test } from "bun:test";
import { fixedClock, Temporal } from "@eatbid/domain";

import {
  directSnapshot, MemoryPastNoticeReader, pastAuctionsFrom, pastGroupOf, PAST_BASE, PAST_OWN_CELL, type PastAuction,
} from "../../../../../../../fixtures/past-splits.fixture";
import { MemoryTicketStore } from "../../../../../../../fixtures/ticket-values.fixture";
import type { PastSplitTarget } from "../../application/past-rounds";
import { ComputedPastSplits, type PastSplitQuery, type PastSplits } from "../../application/past-splits";
import { CachedPastSplits } from "./cached-past-splits";

const NOW = Temporal.Instant.from("2026-12-06T01:00:00Z");
const PARTIES = [71n, 72n, 73n];
const targetOf = (auction: PastAuction, own: Readonly<Record<string, number>> = { 71: PAST_OWN_CELL, 72: PAST_OWN_CELL, 73: PAST_OWN_CELL }): PastSplitTarget =>
  ({ auctionAttemptId: auction.id, baseAmount: PAST_BASE, own: new Map(Object.entries(own).map(([party, cell]) => [BigInt(party), { cell, won: true }])) });
const queryOf = (targets: readonly PastSplitTarget[], overrides: Partial<PastSplitQuery> = {}): PastSplitQuery =>
  ({ groups: [pastGroupOf(PARTIES)], scoreBuildId: 811n, targets, ...overrides });

function harness(auctions = pastAuctionsFrom("2026-06", 1, 3, PARTIES)) {
  const reader = new MemoryPastNoticeReader([...auctions]);
  const asked: bigint[][] = [];
  const source = new ComputedPastSplits(directSnapshot, reader, new MemoryTicketStore([]));
  const counted: PastSplits = { resolve: (query) => { asked.push(query.targets.map((target) => target.auctionAttemptId)); return source.resolve(query); } };
  return { asked, reader, auctions, cached: new CachedPastSplits(counted, fixedClock(NOW)) };
}

describe("지난 공고의 번호표 값 보관", () => {
  test("같은 공고를 다시 물으면 계산하지 않고, 새 공고만 계산한다", async () => {
    const { asked, cached, auctions } = harness();
    const first = await cached.resolve(queryOf(auctions.slice(0, 2).map((auction) => targetOf(auction))));
    const second = await cached.resolve(queryOf(auctions.map((auction) => targetOf(auction))));
    expect(asked).toEqual([[auctions[0]!.id, auctions[1]!.id], [auctions[2]!.id]]);
    expect(second.get(auctions[0]!.id)).toEqual(first.get(auctions[0]!.id)!);
  });

  test("한 화면이 같은 공고를 동시에 물어도 계산은 한 번이다", async () => {
    const { asked, cached, auctions } = harness();
    const query = queryOf(auctions.map((auction) => targetOf(auction)));
    await Promise.all([cached.resolve(query), cached.resolve(query), cached.resolve(query)]);
    expect(asked).toHaveLength(1);
  });

  test("K2나 묶음 구성이 바뀌면 다시 계산하고, 순서만 다르면 보관한 답을 쓴다", async () => {
    const { asked, cached, auctions: [auction] } = harness();
    await cached.resolve(queryOf([targetOf(auction!)]));
    await cached.resolve(queryOf([targetOf(auction!)], { groups: [pastGroupOf([...PARTIES].reverse())] }));
    expect(asked).toHaveLength(1);
    await cached.resolve(queryOf([targetOf(auction!, { 71: PAST_OWN_CELL, 72: 9984, 73: PAST_OWN_CELL })]));
    await cached.resolve(queryOf([targetOf(auction!)], { groups: [pastGroupOf([71n, 72n])] }));
    await cached.resolve(queryOf([targetOf(auction!)], { groups: [pastGroupOf([71n, 72n]), pastGroupOf([73n], 5n)] }));
    expect(asked).toHaveLength(4);
  });

  test("값 목록이 아직 없어 정하지 못한 답은 남기지 않아, 재생 작업이 끝나면 바로 보인다", async () => {
    const { cached, reader, auctions: [auction] } = harness();
    for (const party of PARTIES) reader.withoutList.add(party);
    expect((await cached.resolve(queryOf([targetOf(auction!)]))).get(auction!.id)).toEqual({ values: new Map(), settled: false });
    reader.withoutList.clear();
    expect((await cached.resolve(queryOf([targetOf(auction!)]))).get(auction!.id)!.values.size).toBe(3);
  });

  test("공고 사실을 아직 찾지 못한 답은 남기지 않아 수집된 뒤에 바로 보인다", async () => {
    const { cached, reader } = harness();
    const [late] = reader.auctions.splice(0, 1);
    expect((await cached.resolve(queryOf([targetOf(late!)]))).get(late!.id)).toBeNull();
    reader.auctions.push(late!);
    expect((await cached.resolve(queryOf([targetOf(late!)]))).get(late!.id)!.values.size).toBe(3);
  });

  test("실패한 계산은 남기지 않는다", async () => {
    const { cached: working, auctions: [auction] } = harness();
    let failing = true;
    const cached = new CachedPastSplits({ resolve: (query) => failing ? Promise.reject(new Error("core down")) : working.resolve(query) }, fixedClock(NOW));
    await expect(cached.resolve(queryOf([targetOf(auction!)]))).rejects.toThrow("core down");
    failing = false;
    expect((await cached.resolve(queryOf([targetOf(auction!)]))).get(auction!.id)!.values.size).toBe(3);
  });
});
