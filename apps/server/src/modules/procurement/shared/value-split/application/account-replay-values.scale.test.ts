import { afterAll, describe, expect, spyOn, test } from "bun:test";
import { bidRate, canonicalDecimal, krw, Temporal } from "@eatbid/domain";

import { directSnapshot, MemoryPastNoticeReader, PAST_BASE, type PastAuction } from "../../../../../../fixtures/past-splits.fixture";
import type { RegisteredBusinessRecord } from "../../../../account/application/account-repository";
import type { FirmReplayRecord, ReplayValueReader } from "../../../application/auction-ledger-replay";
import type { SelectableValueModel } from "../../../domain/value-model-selection";
import { AccountReplayValues, type PartyReplayFacts } from "./account-replay-values";
import { ComputedPastSplits, type PastSplits } from "./past-splits";
import type { StoredValueSplitAssignment } from "./value-split-store";

// 서버는 스레드가 하나라 이 계산이 길면 모든 고객의 화면이 그동안 멈춘다. 사업장 10곳이 여러 해를 본 화면이 가장 큰 경우다.
const NINETY = bidRate(canonicalDecimal("90.000", 3));
const PARTIES = Array.from({ length: 10 }, (_, index) => BigInt(71 + index));
const MODELS: readonly SelectableValueModel[] = ["k2", "b0", "v6"];
const numberOf = (party: bigint) => `90000000${party}`;
const BUSINESSES = PARTIES.map((party): RegisteredBusinessRecord => ({
  registeredBusinessId: party, businessNumber: numberOf(party), registeredAt: Temporal.Instant.from("2026-01-10T02:25:00Z"),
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

/** 공고 절반에 업체 열 곳의 배정 기록이 있다. */
function recordsOf(auctions: readonly PastAuction[]): readonly StoredValueSplitAssignment[] {
  return auctions.filter((_, index) => index % 2 === 1).flatMap((auction) => PARTIES.map((party, index) => ({
    assignmentId: auction.id * 10n + BigInt(index), scope: "account", workspaceId: 4n, businessNumber: numberOf(party), auctionAttemptId: auction.id, registeredBusinessId: party,
    baseAmount: PAST_BASE, sequence: index + 1, floorRate: NINETY, cell: 9907 + index * 7, amount: krw(canonicalDecimal(`${900 * (9907 + index * 7)}.00`, 2)),
    reason: "next" as const, method: "learned" as const, methodVersion: "k2-1", basisPeriod: null, basisObservedThrough: null, basisCount: null,
    basisSupplierPartyId: null, expectation: { winRatio: null, firstCell: null, firstWinRatio: null, roundCount: null },
  })));
}

function valuesOf(auctions: PastAuction[], past: PastSplits = new ComputedPastSplits(directSnapshot, new MemoryPastNoticeReader(auctions))): AccountReplayValues {
  const assignments = recordsOf(auctions);
  return new AccountReplayValues(readerOf(auctions), {
    snapshot: directSnapshot,
    businesses: { list: async () => BUSINESSES },
    store: { read: async () => ({ assignments, elsewhere: [], shownAuctionIds: new Set(auctions.map((auction) => auction.id)) }) },
    past,
  });
}

const factsOf = (auctions: readonly PastAuction[]): readonly PartyReplayFacts[] => auctions.flatMap((auction) =>
  auction.entered.map((supplierPartyId) => ({ auctionAttemptId: auction.id, supplierPartyId, floorRate: NINETY, baseAmount: PAST_BASE, openedAt: auction.openedAt })));

describe("사업장이 많고 기간이 긴 계정의 지난 값", () => {
  const conversions = spyOn(Temporal.Instant.prototype, "toZonedDateTimeISO");
  afterAll(() => conversions.mockRestore());

  test("업체가 몇 곳이든 개찰 달은 공고마다 한 번만 계산한다", async () => {
    // 시각을 달로 바꾸는 일이 이 계산에서 가장 오래 걸린다. 시간을 재면 바쁜 CI에서 흔들리므로 횟수를 센다. 나눈 값의 계산은 빈 대역으로 두고 뺀다.
    for (const count of [100, 200]) {
      const auctions = auctionsOf(count);
      const values = valuesOf(auctions, { resolve: async () => new Map() });
      conversions.mockClear();
      await values.read({ workspaceId: 4n, facts: factsOf(auctions) });
      expect(conversions).toHaveBeenCalledTimes(count);
    }
  });

  test("재생 성적이 없는 옛 공고에는 업체마다의 달을 계산하지 않는다", async () => {
    const old = auctionsOf(300).map((auction) => ({ ...auction, id: auction.id + 100_000n }));
    const values = valuesOf([]);
    conversions.mockClear();
    const { values: shown } = await values.read({ workspaceId: 4n, facts: factsOf(old) });
    expect(conversions).toHaveBeenCalledTimes(0);
    expect(new Set([...shown.values()].map((value) => value.state))).toEqual(new Set(["none"]));
  });

  test("물은 사업장의 값만 만든다", async () => {
    const auctions = auctionsOf(60);
    const facts = factsOf(auctions);
    const { values } = await valuesOf(auctions).read({ workspaceId: 4n, facts });
    expect(values.size).toBe(facts.length);
  });
});
