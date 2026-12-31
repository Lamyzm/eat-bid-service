import { afterAll, beforeEach, describe, expect, test } from "bun:test";
import { bidRate, canonicalDecimal, fixedClock, Temporal } from "@eatbid/domain";

import { directSnapshot, MemoryPastNoticeReader, pastNumberOf, pastTicketOf, PAST_BASE, type PastAuction } from "../../../../../../fixtures/past-splits.fixture";
import { AREA, bidsOf, MemoryTicketStore, profileOf, TICKET_NOW } from "../../../../../../fixtures/ticket-values.fixture";
import type { RegisteredBusinessRecord } from "../../../../account/application/account-repository";
import type { FirmReplayRecord, ReplayValueReader } from "../../../application/auction-ledger-replay";
import { kstMonthOf } from "../../../domain/kst-month";
import type { SelectableValueModel } from "../../../domain/value-model-selection";
import { AccountReplayValues, type PartyReplayFacts } from "./account-replay-values";
import { ComputedPastSplits } from "./past-splits";

// 서버는 스레드가 하나라 이 계산이 길면 모든 고객의 화면이 그동안 멈춘다. 사업장 10곳이 여러 해를 본 화면이 가장 큰 경우다.
const NINETY = bidRate(canonicalDecimal("90.000", 3));
const PARTIES = Array.from({ length: 10 }, (_, index) => BigInt(71 + index));
const MODELS: readonly SelectableValueModel[] = ["k2", "b0", "v6"];
const BUSINESSES = PARTIES.map((party): RegisteredBusinessRecord => ({
  registeredBusinessId: party, businessNumber: pastNumberOf(party), registeredAt: Temporal.Instant.from("2026-01-10T02:25:00Z"),
  supplier: { kind: "linked", supplierPartyId: party }, location: null,
}));

/** 여섯 달에 고루 개찰한 공고다. 공고마다 업체 1~5곳이 넣었다. */
function auctionsOf(count: number): PastAuction[] {
  const start = Temporal.Instant.from("2026-01-02T02:00:00Z");
  return Array.from({ length: count }, (_, index) => ({
    id: BigInt(5_000 + index),
    openedAt: start.add({ minutes: Math.floor(index * 170 * 1_440 / count) }),
    entered: Array.from({ length: 1 + index % 5 }, (_unused, turn) => PARTIES[(index * 3 + turn * 7) % PARTIES.length]!),
  }));
}

function readerOf(auctions: readonly PastAuction[]): ReplayValueReader {
  const byParty = new Map(PARTIES.map((party): [bigint, FirmReplayRecord] => [party, {
    months: [],
    rounds: new Map(auctions.filter((auction) => auction.entered.includes(party)).map((auction) => [auction.id, new Map(MODELS.map((modelId, shift) =>
      [modelId, { modelId, multipleTenThousandths: 9900 + Number((party + auction.id) % 40n) + shift * 4, won: false, inSample: false }]))])),
  }]));
  return { read: async () => ({ build: { buildId: 1n, computedAt: Temporal.Instant.from("2026-07-01T00:00:00Z") }, byParty }) };
}

/** 공고 절반에서 업체 열 곳이 번호를 받았다. */
function valuesOf(auctions: PastAuction[]): { readonly values: AccountReplayValues; readonly store: MemoryTicketStore } {
  const store = new MemoryTicketStore(PARTIES.map((party) => profileOf([{ id: party, number: pastNumberOf(party), firm: party }])));
  store.tickets.push(...auctions.filter((_, index) => index % 2 === 1)
    .flatMap((auction) => PARTIES.map((party, index) => pastTicketOf(auction.id, party, 9907 + index * 7, index + 1))));
  store.bidMonths.push(...PARTIES.map((party, index) => bidsOf(party, 10 + index * 20)));
  const past = new ComputedPastSplits(directSnapshot, new MemoryPastNoticeReader(auctions), store);
  return {
    store,
    values: new AccountReplayValues(readerOf(auctions), {
      snapshot: directSnapshot, businesses: { list: async () => BUSINESSES }, tickets: store, past, clock: fixedClock(TICKET_NOW),
    }),
  };
}

const factsOf = (auctions: readonly PastAuction[]): readonly PartyReplayFacts[] => auctions.flatMap((auction) =>
  auction.entered.map((supplierPartyId) => ({ auctionAttemptId: auction.id, supplierPartyId, floorRate: NINETY, baseAmount: PAST_BASE, openedAt: auction.openedAt })));

/**
 * 시각을 달로 바꾼 횟수를 센다. `kstMonthOf`는 시각을 정수로 한 번 읽어 달을 세므로 그 읽기를 센다. 시간을 재면 바쁜 CI에서 흔들린다.
 */
function countMonthReads(): { readonly reset: () => void; readonly count: () => number; readonly restore: () => void } {
  const owner = Temporal.Instant.prototype;
  const original = Object.getOwnPropertyDescriptor(owner, "epochMilliseconds")!;
  let count = 0;
  Object.defineProperty(owner, "epochMilliseconds", {
    ...original,
    get(this: Temporal.Instant): number {
      count += 1;
      return original.get!.call(this) as number;
    },
  });
  return { reset: () => { count = 0; }, count: () => count, restore: () => Object.defineProperty(owner, "epochMilliseconds", original) };
}

describe("사업장이 많고 기간이 긴 계정의 지난 값", () => {
  const months = countMonthReads();
  afterAll(() => months.restore());
  // 달 계산이 시각을 다른 길로 읽게 바뀌면 아래의 `0번`은 무엇이 나빠져도 통과한다. 세는 방법이 아직 맞는지 시험마다 먼저 본다.
  beforeEach(() => {
    months.reset();
    kstMonthOf(Temporal.Instant.from("2026-01-02T02:00:00Z"));
    expect(months.count()).toBe(1);
  });

  test("업체가 몇 곳이든 올라온 달은 차례를 정할 공고마다 한 번만 계산한다", async () => {
    for (const count of [100, 200]) {
      const auctions = auctionsOf(count);
      const { values } = valuesOf(auctions);
      months.reset();
      await values.read({ workspaceId: 4n, facts: factsOf(auctions) });
      // 번호가 없고 둘 이상 넣은 공고다.
      expect(months.count()).toBe(auctions.filter((auction, index) => index % 2 === 0 && auction.entered.length > 1).length);
    }
  });

  test("지역과 품목이 같은 공고가 수백 건이어도 지난 투찰은 업체마다 한 번만 훑는다", async () => {
    const auctions = auctionsOf(300);
    const { values, store } = valuesOf(auctions);
    let scanned = 0;
    const read = store.readBidMonths.bind(store);
    store.readBidMonths = async (transaction, query) => (await read(transaction, query)).map((entry) =>
      Object.defineProperty({ ...entry }, "areaIds", { enumerable: true, get: () => { scanned += 1; return [AREA]; } }));
    await values.read({ workspaceId: 4n, facts: factsOf(auctions) });
    expect(scanned).toBeGreaterThan(0);
    expect(scanned).toBeLessThanOrEqual(PARTIES.length);
  });

  test("재생 성적이 없는 옛 공고에는 달을 계산하지 않고 번호도 묻지 않는다", async () => {
    const old = auctionsOf(300).map((auction) => ({ ...auction, id: auction.id + 100_000n }));
    const { values, store } = valuesOf([]);
    months.reset();
    const { values: shown } = await values.read({ workspaceId: 4n, facts: factsOf(old) });
    expect([months.count(), store.pastCalls.tickets]).toEqual([0, 0]);
    expect(new Set([...shown.values()].map((value) => value.state))).toEqual(new Set(["none"]));
  });

  test("물은 사업장의 값만 만든다", async () => {
    const auctions = auctionsOf(60);
    const facts = factsOf(auctions);
    const { values } = await valuesOf(auctions).values.read({ workspaceId: 4n, facts });
    expect(values.size).toBe(facts.length);
  });
});
