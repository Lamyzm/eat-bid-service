import { describe, expect, test } from "bun:test";
import { fixedClock, Temporal } from "@eatbid/domain";

import { directSnapshot, MemoryPastNoticeReader, pastAuctionsFrom, PAST_BASE, type PastAuction } from "../../../../../../../fixtures/past-splits.fixture";
import { ComputedPastSplits, type PastSplits, type PastSplitTarget } from "../../application/past-splits";
import type { PastSplitFirm } from "../../domain/past-value-split";
import { CachedPastSplits } from "./cached-past-splits";

const PARTIES = [71n, 72n, 73n];
const firm = (supplierPartyId: bigint, overrides: Partial<PastSplitFirm> = {}): PastSplitFirm => ({
  supplierPartyId, registeredBusinessId: supplierPartyId - 60n, ownCell: 9985, recorded: null, carriedCell: null, elsewhereCell: null, ...overrides,
});
const targetOf = (auction: PastAuction, firms: readonly PastSplitFirm[] = PARTIES.map((party) => firm(party))): PastSplitTarget =>
  ({ auctionAttemptId: auction.id, openedAt: auction.openedAt, baseAmount: PAST_BASE, firms, reservedCells: [] });
/** 2026-01부터 여섯 달, 달마다 30건이다. 석 달 창이면 90건이라 최소 공고 수(70)를 넘는다. */
const history = () => [...pastAuctionsFrom("2026-01", 6, 30, PARTIES)];
const inJune = (auctions: readonly PastAuction[]) => auctions.filter((auction) => auction.openedAt.toString().startsWith("2026-06"));

describe("지난 공고의 나눈 값 보관", () => {
  const NOW = Temporal.Instant.from("2026-12-06T01:00:00Z");
  const counting = (reader = new MemoryPastNoticeReader(history())) => {
    const asked: bigint[][] = [];
    const source = new ComputedPastSplits(directSnapshot, reader);
    const counted: PastSplits = { resolve: (input) => { asked.push(input.targets.map((target) => target.auctionAttemptId)); return source.resolve(input); } };
    return { asked, counted, targets: inJune(reader.auctions).slice(0, 3) };
  };

  test("같은 공고를 다시 물으면 계산하지 않고, 새 공고만 계산한다", async () => {
    const { asked, counted, targets } = counting();
    const cached = new CachedPastSplits(counted, fixedClock(NOW));
    const first = await cached.resolve({ supplierPartyIds: PARTIES, targets: targets.slice(0, 2).map((auction) => targetOf(auction)) });
    const second = await cached.resolve({ supplierPartyIds: PARTIES, targets: targets.map((auction) => targetOf(auction)) });
    expect(asked).toEqual([[targets[0]!.id, targets[1]!.id], [targets[2]!.id]]);
    expect(second.get(targets[0]!.id)).toEqual(first.get(targets[0]!.id)!);
  });

  test("한 화면이 같은 공고를 동시에 물어도 계산은 한 번이다", async () => {
    const { asked, counted, targets } = counting();
    const cached = new CachedPastSplits(counted, fixedClock(NOW));
    const input = { supplierPartyIds: PARTIES, targets: targets.map((auction) => targetOf(auction)) };
    await Promise.all([cached.resolve(input), cached.resolve(input), cached.resolve(input)]);
    expect(asked).toHaveLength(1);
  });

  test("모델 값의 칸이나 배정 기록이 바뀐 공고는 다시 계산한다", async () => {
    const { asked, counted, targets } = counting();
    const cached = new CachedPastSplits(counted, fixedClock(NOW));
    const ask = (...firms: readonly PastSplitFirm[]) => cached.resolve({ supplierPartyIds: PARTIES, targets: [targetOf(targets[0]!, firms)] });
    await ask(firm(71n), firm(72n));
    await ask(firm(71n), firm(72n, { ownCell: 9984 }));
    await ask(firm(71n), firm(72n, { recorded: { cell: 9970, sequence: 1 } }));
    await ask(firm(72n), firm(71n));
    expect(asked).toHaveLength(3);
    await cached.resolve({ supplierPartyIds: PARTIES, targets: [{ ...targetOf(targets[0]!, [firm(71n), firm(72n)]), reservedCells: [9991] }] });
    expect(asked).toHaveLength(4);
  });

  test("공고 사실을 아직 찾지 못한 답은 남기지 않아 수집된 뒤에 바로 보인다", async () => {
    const auctions = history();
    const [late] = inJune(auctions);
    const cached = (known: readonly PastAuction[]) => counting(new MemoryPastNoticeReader([...known])).counted;
    let source = cached(auctions.filter((auction) => auction !== late));
    const splits = new CachedPastSplits({ resolve: (input) => source.resolve(input) }, fixedClock(NOW));
    const input = { supplierPartyIds: PARTIES, targets: [targetOf(late!)] };
    expect((await splits.resolve(input)).get(late!.id)).toBeNull();
    source = cached(auctions);
    expect((await splits.resolve(input)).get(late!.id)!.size).toBe(3);
  });

  test("실패한 계산은 남기지 않는다", async () => {
    const { counted, targets } = counting();
    let failing = true;
    const cached = new CachedPastSplits({ resolve: (input) => failing ? Promise.reject(new Error("core down")) : counted.resolve(input) }, fixedClock(NOW));
    const input = { supplierPartyIds: PARTIES, targets: [targetOf(targets[0]!)] };
    await expect(cached.resolve(input)).rejects.toThrow("core down");
    failing = false;
    expect((await cached.resolve(input)).get(targets[0]!.id)!.size).toBe(3);
  });
});
