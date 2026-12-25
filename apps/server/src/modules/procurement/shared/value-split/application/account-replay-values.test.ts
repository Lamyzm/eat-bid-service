import { describe, expect, test } from "bun:test";
import { bidRate, canonicalDecimal, krw, Temporal } from "@eatbid/domain";

import { MemoryValueSplitStore } from "../../../../../../fixtures/account-values.fixture";
import { directSnapshot, MemoryPastNoticeReader, pastAuctionsFrom, PAST_BASE, type PastAuction } from "../../../../../../fixtures/past-splits.fixture";
import type { RegisteredBusinessRecord } from "../../../../account/application/account-repository";
import { readReplayValues, replayKey, type FirmReplayRecord, type LedgerReplay, type ReplayValueReader } from "../../../application/auction-ledger-replay";
import type { SelectableValueModel } from "../../../domain/value-model-selection";
import { AccountReplayValues, type PartyReplayFacts, type PastSplitSources } from "./account-replay-values";
import { ComputedPastSplits } from "./past-splits";
import type { StoredValueSplitAssignment } from "./value-split-store";

const WORKSPACE = 4n;
const NINETY = bidRate(canonicalDecimal("90.000", 3));
const BUILD = { buildId: 5441n, computedAt: Temporal.Instant.from("2026-07-01T00:00:00Z") };
const CELLS: Readonly<Record<SelectableValueModel, number>> = { k2: 9985, b0: 9990, v6: 9978 };

const business = (registeredBusinessId: bigint, supplierPartyId: bigint | null, businessNumber = `90000000${registeredBusinessId}`): RegisteredBusinessRecord => ({
  registeredBusinessId,
  businessNumber,
  registeredAt: Temporal.Instant.from("2026-01-10T02:25:00Z"),
  supplier: supplierPartyId === null ? { kind: "unobserved" } : { kind: "linked", supplierPartyId },
  location: null,
});
const THREE = [business(11n, 71n), business(12n, 72n), business(13n, 73n)];

const factOf = (auction: PastAuction, supplierPartyId: bigint, overrides: Partial<PartyReplayFacts> = {}): PartyReplayFacts =>
  ({ auctionAttemptId: auction.id, supplierPartyId, floorRate: NINETY, baseAmount: PAST_BASE, openedAt: auction.openedAt, ...overrides });

/** 세 업체의 모델 값이 공고마다 모두 같은 성적이다. `scored`에 없는 업체는 성적이 없다. */
function replayOf(auctions: readonly PastAuction[], scored: readonly bigint[] = [71n, 72n, 73n], cells = CELLS): ReplayValueReader {
  const rounds = (party: bigint): FirmReplayRecord["rounds"] => new Map(auctions.filter((auction) => auction.entered.includes(party)).map((auction) =>
    [auction.id, new Map((Object.keys(cells) as SelectableValueModel[]).map((modelId) =>
      [modelId, { modelId, multipleTenThousandths: cells[modelId], won: true, inSample: false }]))]));
  return {
    read: ({ supplierPartyIds }) => Promise.resolve({
      build: BUILD, byParty: new Map(scored.filter((party) => supplierPartyIds.includes(party)).map((party) => [party, { months: [], rounds: rounds(party) }])),
    }),
  };
}

function harness(options: { readonly businesses?: readonly RegisteredBusinessRecord[]; readonly entered?: readonly bigint[]; readonly scored?: readonly bigint[]; readonly cells?: typeof CELLS } = {}) {
  const businesses = options.businesses ?? THREE;
  const auctions = [...pastAuctionsFrom("2026-01", 6, 30, options.entered ?? [71n, 72n, 73n])];
  const june = auctions.filter((auction) => auction.openedAt.toString().startsWith("2026-06"));
  const reader = new MemoryPastNoticeReader(auctions);
  const store = new MemoryValueSplitStore(new Map(businesses.map((entry) => [entry.registeredBusinessId, entry.businessNumber])));
  const replay = replayOf(auctions, options.scored, options.cells);
  const sources: PastSplitSources = { snapshot: directSnapshot, businesses: { list: async () => businesses }, store, past: new ComputedPastSplits(directSnapshot, reader) };
  return { june, reader, store, replay, off: new AccountReplayValues(replay), on: new AccountReplayValues(replay, sources) };
}

const assignment = (auction: PastAuction, businessNumber: string, cell: number, sequence: number, overrides: Partial<StoredValueSplitAssignment> = {}): StoredValueSplitAssignment => ({
  assignmentId: BigInt(sequence), scope: "account", workspaceId: WORKSPACE, businessNumber,
  auctionAttemptId: auction.id, registeredBusinessId: 11n, baseAmount: PAST_BASE, sequence, floorRate: NINETY, cell,
  amount: krw(canonicalDecimal(`${900 * cell}.00`, 2)), reason: "next", method: "learned", methodVersion: "k2-1", basisPeriod: null, basisObservedThrough: null,
  basisCount: null, basisSupplierPartyId: null, expectation: { winRatio: null, firstCell: null, firstWinRatio: null, roundCount: null }, ...overrides,
});
const amountOf = (value: LedgerReplay | undefined) => value?.state === "value" ? value.value.amount.amount : value?.state ?? "missing";
const all = (auctions: readonly PastAuction[], parties = [71n, 72n, 73n]) => auctions.flatMap((auction) => parties.map((party) => factOf(auction, party)));

describe("계정의 지난 eatbid 값", () => {
  test("스위치가 꺼졌으면 재생 성적의 값을 그대로 낸다", async () => {
    const { off, replay, june } = harness();
    const facts = [...all(june), factOf(june[0]!, 71n, { auctionAttemptId: 9n, floorRate: bidRate(canonicalDecimal("88.000", 3)) })];
    const { build, values, read } = await readReplayValues(replay, facts);
    expect(await off.read({ workspaceId: WORKSPACE, facts })).toEqual({ build, values, unsplit: read, splitRule: null });
  });

  test("셋이 함께 넣은 공고마다 값이 모두 다르고 낙찰은 많아야 한 곳이다", async () => {
    const { on, june, reader } = harness();
    const { values } = await on.read({ workspaceId: WORKSPACE, facts: all(june) });
    for (const auction of june) {
      const shown = [71n, 72n, 73n].map((party) => values.get(replayKey(party, auction.id))!);
      expect(new Set(shown.map(amountOf)).size).toBe(3);
      expect(shown.filter((value) => value.state === "value" && value.won).length).toBeLessThanOrEqual(1);
      // 처음 넣은 업체가 자기 모델 값을 받는다.
      expect(amountOf(values.get(replayKey(auction.entered[0]!, auction.id)))).toBe("8986500.00");
    }
    expect(reader.calls).toEqual({ submissions: 1, notices: 1 });
  });

  test("사업장을 한 곳만 골라 물어도 모두 물었을 때와 같은 값이다", async () => {
    const { on, june } = harness();
    const everyone = await on.read({ workspaceId: WORKSPACE, facts: all(june) });
    const alone = await on.read({ workspaceId: WORKSPACE, facts: june.map((auction) => factOf(auction, 72n)) });
    for (const auction of june) expect(alone.values.get(replayKey(72n, auction.id))).toEqual(everyone.values.get(replayKey(72n, auction.id))!);
  });

  test("배정 기록이 있는 공고는 모델 값이 다시 계산돼도 기록한 금액 그대로다", async () => {
    for (const cells of [CELLS, { k2: 10010, b0: 10012, v6: 9950 }]) {
      const { on, june, store } = harness({ cells });
      const recorded = [assignment(june[0]!, "9000000011", 9961, 1), assignment(june[0]!, "9000000012", 9993, 2), assignment(june[0]!, "9000000013", 9972, 3)];
      store.assignments.push(...recorded);
      const { values } = await on.read({ workspaceId: WORKSPACE, facts: all(june.slice(0, 2)) });
      expect([71n, 72n, 73n].map((party) => amountOf(values.get(replayKey(party, june[0]!.id))))).toEqual(recorded.map((entry) => entry.amount.amount));
    }
  });

  test("방식 줄은 나누지 않는다", async () => {
    const { on, replay, june } = harness();
    const facts = all(june.slice(0, 1));
    const read = await on.read({ workspaceId: WORKSPACE, facts });
    const plain = await replay.read({ supplierPartyIds: [71n, 72n, 73n], auctionAttemptIds: [june[0]!.id] });
    expect(read.unsplit.byParty.get(72n)!.rounds.get(june[0]!.id)).toEqual(plain.byParty.get(72n)!.rounds.get(june[0]!.id)!);
    expect(read.build).toEqual(BUILD);
  });

  test("해지한 사업장이 받은 칸은 남은 사업장에 다시 주지 않는다", async () => {
    for (const remaining of [[THREE[1]!], THREE.slice(1)]) {
      const { on, june, store } = harness({ businesses: remaining });
      // 해지한 사업장(9000000011)이 모델 값과 같은 칸을 받아 두었다.
      store.assignments.push(assignment(june[0]!, "9000000011", CELLS.k2, 1));
      const parties = remaining.map((entry) => entry.supplier.kind === "linked" ? entry.supplier.supplierPartyId : 0n);
      const { values, splitRule } = await on.read({ workspaceId: WORKSPACE, facts: all(june.slice(0, 1), parties) });
      const shown = parties.map((party) => amountOf(values.get(replayKey(party, june[0]!.id))));
      expect(splitRule).not.toBeNull();
      expect(shown).not.toContain("8986500.00");
      expect(new Set(shown).size).toBe(parties.length);
    }
  });

  test("사업장이 하나인 계정은 공고 사실을 읽지 않고 재생 성적의 값 그대로다", async () => {
    const { on, off, june, reader } = harness({ businesses: [business(11n, 71n)] });
    const facts = june.map((auction) => factOf(auction, 71n));
    expect((await on.read({ workspaceId: WORKSPACE, facts })).values).toEqual((await off.read({ workspaceId: WORKSPACE, facts })).values);
    expect(reader.calls).toEqual({ submissions: 0, notices: 0 });
  });

  test("여러 사업장 가운데 한 곳만 넣은 공고도 재생 성적의 값 그대로다", async () => {
    const { on, off, june, reader } = harness({ entered: [72n] });
    const facts = all(june);
    expect((await on.read({ workspaceId: WORKSPACE, facts })).values).toEqual((await off.read({ workspaceId: WORKSPACE, facts })).values);
    expect(reader.calls.notices).toBe(0);
  });

  test("성적이 아직 없는 업체는 기록이 있어도 계산 전이다", async () => {
    const { on, june, store } = harness({ scored: [71n, 72n] });
    store.assignments.push(assignment(june[0]!, "9000000013", 9972, 1));
    const { values } = await on.read({ workspaceId: WORKSPACE, facts: all(june.slice(0, 1)) });
    expect(values.get(replayKey(73n, june[0]!.id))).toEqual({ state: "none", reason: "not-computed" });
    expect(amountOf(values.get(replayKey(71n, june[0]!.id)))).not.toBe("none");
  });

  test("하한 90%가 아닌 줄과 묻지 않은 달의 재료는 건드리지 않는다", async () => {
    const { on, june, store, reader } = harness();
    const facts = [factOf(june[0]!, 71n, { floorRate: bidRate(canonicalDecimal("88.000", 3)) })];
    const { values } = await on.read({ workspaceId: WORKSPACE, facts });
    expect(values.get(replayKey(71n, june[0]!.id))).toEqual({ state: "none", reason: "not-offered" });
    expect([store.calls.read, reader.calls.notices]).toEqual([0, 0]);
  });

  test("배정이나 공고 사실을 읽지 못하면 나누지 않은 값을 내지 않고 실패한다", async () => {
    const { june, replay } = harness();
    const broken = new AccountReplayValues(replay, {
      snapshot: directSnapshot, businesses: { list: async () => THREE },
      store: new MemoryValueSplitStore(new Map()), past: { resolve: () => Promise.reject(new Error("core down")) },
    });
    await expect(broken.read({ workspaceId: WORKSPACE, facts: all(june) })).rejects.toThrow("core down");
  });
});
