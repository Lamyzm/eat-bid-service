import { describe, expect, test } from "bun:test";
import { Temporal } from "@eatbid/domain";

import { directSnapshot, MemoryPastNoticeReader, pastAuctionsFrom, PAST_BASE, type PastAuction } from "../../../../../../fixtures/past-splits.fixture";
import type { PastSplitFirm } from "../domain/past-value-split";
import { ComputedPastSplits, type PastSplitTarget } from "./past-splits";

const PARTIES = [71n, 72n, 73n];
const firm = (supplierPartyId: bigint, overrides: Partial<PastSplitFirm> = {}): PastSplitFirm => ({
  supplierPartyId, registeredBusinessId: supplierPartyId - 60n, ownCell: 9985, recorded: null, carriedCell: null, elsewhereCell: null, ...overrides,
});
const targetOf = (auction: PastAuction, firms: readonly PastSplitFirm[] = PARTIES.map((party) => firm(party))): PastSplitTarget =>
  ({ auctionAttemptId: auction.id, openedAt: auction.openedAt, baseAmount: PAST_BASE, firms, reservedCells: [] });
/** 2026-01부터 여섯 달, 달마다 30건이다. 석 달 창이면 90건이라 최소 공고 수(70)를 넘는다. */
const history = () => [...pastAuctionsFrom("2026-01", 6, 30, PARTIES)];
const inJune = (auctions: readonly PastAuction[]) => auctions.filter((auction) => auction.openedAt.toString().startsWith("2026-06"));

describe("지난 공고들의 나눈 값 계산", () => {
  test("공고 수와 상관없이 투찰 시각 한 번과 공고 사실 한 번만 읽고 앞 석 달부터 읽는다", async () => {
    const reader = new MemoryPastNoticeReader(history());
    const targets = inJune(reader.auctions).map((auction) => targetOf(auction));
    const splits = await new ComputedPastSplits(directSnapshot, reader).resolve({ supplierPartyIds: PARTIES, targets });
    expect(reader.calls).toEqual({ submissions: 1, notices: 1 });
    expect(reader.windows).toEqual([{ openedFrom: "2026-02-28T15:00:00Z", openedBefore: "2026-06-30T15:00:00Z" }]);
    expect(splits.size).toBe(30);
    for (const split of splits.values()) {
      expect(new Set([...split!.values()].map((value) => value.cell)).size).toBe(3);
      expect([...split!.values()].filter((value) => value.won).length).toBeLessThanOrEqual(1);
    }
  });

  test("투찰한 뒤에 개찰한 회차를 더해도 지난 값이 바뀌지 않는다", async () => {
    const before = history();
    const targets = inJune(before).map((auction) => targetOf(auction));
    const later = pastAuctionsFrom("2026-06", 3, 200, PARTIES).map((auction) => ({ ...auction, id: auction.id + 9_000n }));
    const resolve = (auctions: PastAuction[]) =>
      new ComputedPastSplits(directSnapshot, new MemoryPastNoticeReader(auctions)).resolve({ supplierPartyIds: PARTIES, targets });
    expect(await resolve([...before, ...later])).toEqual(await resolve(before));
  });

  test("달을 넘겨 개찰한 공고는 넣은 달보다 앞선 회차만 쓴다", async () => {
    const straddling: PastAuction = { id: 7_777n, openedAt: Temporal.Instant.from("2026-06-01T02:00:00Z"), entered: PARTIES };
    const reader = new MemoryPastNoticeReader([...history(), straddling]);
    await new ComputedPastSplits(directSnapshot, reader).resolve({ supplierPartyIds: PARTIES, targets: [targetOf(straddling)] });
    // 5월에 넣었으므로 창은 2월부터다. 6월에 넣은 공고면 3월부터다.
    expect(reader.windows[0]!.openedFrom).toBe("2026-01-31T15:00:00Z");
  });

  test("공고 사실을 찾지 못한 공고는 값을 지어내지 않는다", async () => {
    const missing: PastAuction = { id: 8_888n, openedAt: Temporal.Instant.from("2026-06-10T02:00:00Z"), entered: PARTIES };
    const splits = await new ComputedPastSplits(directSnapshot, new MemoryPastNoticeReader(history()))
      .resolve({ supplierPartyIds: PARTIES, targets: [targetOf(missing)] });
    expect(splits.get(8_888n)).toBeNull();
  });

  test("공고마다 밀린 다른 요청에 차례를 준다", async () => {
    const reader = new MemoryPastNoticeReader(history());
    const targets = inJune(reader.auctions).map((auction) => targetOf(auction));
    let resolved = false;
    let turns = 0;
    const otherRequest = () => {
      if (resolved) return;
      turns += 1;
      setImmediate(otherRequest);
    };
    setImmediate(otherRequest);
    await new ComputedPastSplits(directSnapshot, reader).resolve({ supplierPartyIds: PARTIES, targets });
    resolved = true;
    expect(turns).toBeGreaterThanOrEqual(targets.length - 1);
  });

  test("물을 공고가 없으면 읽지 않는다", async () => {
    const reader = new MemoryPastNoticeReader(history());
    expect((await new ComputedPastSplits(directSnapshot, reader).resolve({ supplierPartyIds: PARTIES, targets: [] })).size).toBe(0);
    expect(reader.calls).toEqual({ submissions: 0, notices: 0 });
  });
});
