import { describe, expect, test } from "bun:test";
import { bidRate, canonicalDecimal, Temporal } from "@eatbid/domain";

import {
  directSnapshot, MemoryPastNoticeReader, pastAuctionsFrom, pastNumberOf, pastTicketOf, PAST_BASE, PAST_OWN_CELL, PAST_WORKSPACE, seenLineOf, type PastAuction,
} from "../../../../../../fixtures/past-splits.fixture";
import { LongComputation } from "../../../../../platform/event-loop/long-computation";
import { bidsOf, MemoryTicketStore, profileOf } from "../../../../../../fixtures/ticket-values.fixture";
import type { RegisteredBusinessRecord } from "../../../../account/application/account-repository";
import { readReplayValues, replayKey, type FirmReplayRecord, type LedgerReplay, type ReplayValueReader } from "../../../application/auction-ledger-replay";
import type { SelectableValueModel } from "../../../domain/value-model-selection";
import { AccountReplayValues, type PartyReplayFacts } from "./account-replay-values";
import { ComputedPastSplits } from "./past-splits";

const NINETY = bidRate(canonicalDecimal("90.000", 3));
const EIGHTY_EIGHT = bidRate(canonicalDecimal("88.000", 3));
const BUILD = { buildId: 5441n, computedAt: Temporal.Instant.from("2026-07-01T00:00:00Z") };
type Cells = Readonly<Partial<Record<SelectableValueModel, number>>>;
const CELLS: Cells = { k2: PAST_OWN_CELL, b0: 9990, v6: 9978 };
const PARTIES = [71n, 72n, 73n];
const NOT_COMPUTED: LedgerReplay = { state: "none", reason: "not-computed" };

const business = (supplierPartyId: bigint): RegisteredBusinessRecord => ({
  registeredBusinessId: supplierPartyId - 60n,
  businessNumber: pastNumberOf(supplierPartyId),
  registeredAt: Temporal.Instant.from("2026-01-10T02:25:00Z"),
  supplier: { kind: "linked", supplierPartyId },
  location: null,
});
/** 다른 계정에 등록된 사업장이다. */
const elsewhere = (party: bigint, workspaceId: bigint) => profileOf([{ id: party - 60n, number: pastNumberOf(party), firm: party, workspaceId }]);

const factOf = (auction: PastAuction, supplierPartyId: bigint, overrides: Partial<PartyReplayFacts> = {}): PartyReplayFacts =>
  ({ auctionAttemptId: auction.id, supplierPartyId, floorRate: NINETY, baseAmount: PAST_BASE, openedAt: auction.openedAt, ...overrides });
const all = (auctions: readonly PastAuction[], parties: readonly bigint[] = PARTIES) => auctions.flatMap((auction) => parties.map((party) => factOf(auction, party)));

/** 업체마다 넣은 공고에 방식 세 줄이 있는 성적이다. `scored`에 없는 업체는 성적이 없다. */
function replayOf(auctions: readonly PastAuction[], scored: readonly bigint[], cells: Cells): ReplayValueReader {
  const rounds = (party: bigint): FirmReplayRecord["rounds"] => new Map(auctions.filter((auction) => auction.entered.includes(party)).map((auction) =>
    [auction.id, new Map((Object.keys(cells) as SelectableValueModel[]).map((modelId) =>
      [modelId, { modelId, multipleTenThousandths: cells[modelId]!, won: true, inSample: true }]))]));
  return {
    read: ({ supplierPartyIds }) => Promise.resolve({
      build: BUILD, byParty: new Map(scored.filter((party) => supplierPartyIds.includes(party)).map((party) => [party, { months: [], rounds: rounds(party) }])),
    }),
  };
}

function harness(options: {
  /** 이 계정에 등록된 사업장이다. */
  readonly mine?: readonly bigint[];
  readonly entered?: readonly bigint[];
  readonly june?: PastAuction[];
  readonly scored?: readonly bigint[];
  readonly cells?: Cells;
  /** 번호표가 읽을 수 있는 모든 계정의 등록 번호다. */
  readonly profiles?: MemoryTicketStore["profiles"];
} = {}) {
  const { mine = PARTIES, entered = PARTIES, scored = PARTIES, cells = CELLS } = options;
  const june = options.june ?? pastAuctionsFrom("2026-06", 1, 30, entered);
  const reader = new MemoryPastNoticeReader(june, cells.k2);
  const store = new MemoryTicketStore(options.profiles ?? []);
  // 72가 이 지역에 가장 많이 넣었다.
  store.bidMonths.push(bidsOf(71n, 10), bidsOf(72n, 100), bidsOf(73n, 30));
  const replay = replayOf(june, scored, cells);
  const past = new ComputedPastSplits(directSnapshot, reader, store);
  const on = (businesses = mine) => new AccountReplayValues(replay, {
    snapshot: directSnapshot, businesses: { list: async () => businesses.map(business) }, tickets: store, past,
  });
  const read = (facts: readonly PartyReplayFacts[], values = on()) => values.read({ workspaceId: PAST_WORKSPACE, facts });
  return { june, reader, store, replay, on, read, off: new AccountReplayValues(replay) };
}

const amountOf = (value: LedgerReplay | undefined): string => value?.state === "value" ? value.value.amount.amount : value?.state ?? "missing";
const K2_AMOUNT = "8986500.00";

describe("번호표 재료가 없는 계산의 지난 값", () => {
  test("재생 성적에서 그 달 선정 값을 그대로 낸다", async () => {
    const { off, replay, june } = harness();
    const facts = [...all(june), factOf(june[0]!, 71n, { auctionAttemptId: 9n, floorRate: EIGHTY_EIGHT })];
    const { build, values, read } = await readReplayValues(replay, facts);
    expect(await off.read({ workspaceId: PAST_WORKSPACE, facts })).toEqual({ build, values, unsplit: read, splitRule: null });
  });

  test("K2가 없는 달은 지금처럼 B0 값이다", async () => {
    const { off, june } = harness({ cells: { b0: 9990 } });
    const { values } = await off.read({ workspaceId: PAST_WORKSPACE, facts: [factOf(june[0]!, 71n)] });
    expect(values.get(replayKey(71n, june[0]!.id))).toMatchObject({ state: "value", modelId: "b0" });
  });
});

describe("번호표로 정한 지난 값", () => {
  test("셋이 함께 넣은 공고마다 값이 모두 다르고, 이 지역에 많이 넣은 업체가 자기 K2를 받으며, 낙찰은 많아야 한 곳이다", async () => {
    const { read, june, reader } = harness();
    const { values, splitRule } = await read(all(june));
    for (const auction of june) {
      const shown = PARTIES.map((party) => values.get(replayKey(party, auction.id))!);
      expect(new Set(shown.map(amountOf)).size).toBe(3);
      expect(shown.filter((value) => value.state === "value" && value.won).length).toBeLessThanOrEqual(1);
      expect(amountOf(values.get(replayKey(72n, auction.id)))).toBe(K2_AMOUNT);
    }
    expect(reader.calls).toEqual({ notices: 1, lists: 1 });
    expect(splitRule).toBe("past-split-3");
  });

  test("사업장을 한 곳만 골라 물어도 모두 물었을 때와 같은 값이고, 묻지 않은 사업장의 값은 싣지 않는다", async () => {
    const { read, june } = harness();
    const everyone = await read(all(june));
    const alone = await read(june.map((auction) => factOf(auction, 73n)));
    expect(alone.values.size).toBe(june.length);
    for (const auction of june) expect(alone.values.get(replayKey(73n, auction.id))).toEqual(everyone.values.get(replayKey(73n, auction.id))!);
  });

  test("번호를 받은 공고는 K2가 다시 계산돼도 받은 금액 그대로이고, 표본 안이라고 말하지 않는다", async () => {
    for (const cells of [CELLS, { k2: 10010, b0: 10012, v6: 9950 }]) {
      const { read, june, store } = harness({ cells });
      const tickets = [pastTicketOf(june[0]!.id, 71n, 9961, 1), pastTicketOf(june[0]!.id, 72n, 9993, 2), pastTicketOf(june[0]!.id, 73n, 9972, 3)];
      store.tickets.push(...tickets);
      store.seenLines.push(...tickets.map((ticket, index) => seenLineOf(ticket, PARTIES[index]!)));
      const { values } = await read(all(june.slice(0, 2)));
      const [first, second] = june.map((auction) => PARTIES.map((party) => values.get(replayKey(party, auction.id))!));
      expect(first!.map(amountOf)).toEqual(tickets.map((ticket) => ticket.amount.amount));
      expect(first!.map((value) => value.state === "value" && value.inSample)).toEqual([false, false, false]);
      expect(second!.map((value) => value.state === "value" && value.inSample)).toEqual([true, true, true]);
    }
  });

  test("K2가 없는 달은 B0로 채우지 않고 계산 전이다", async () => {
    const { read, june, reader } = harness({ cells: { b0: 9990, v6: 9978 } });
    const { values, unsplit } = await read(all(june));
    expect([...values.values()].every((value) => value.state === "none" && value.reason === "not-computed")).toBe(true);
    expect(reader.calls.notices).toBe(0);
    // 방식 줄은 그대로 남아 관리자 화면이 B0를 볼 수 있다.
    expect(unsplit.byParty.get(71n)!.rounds.get(june[0]!.id)!.get("b0")!.multipleTenThousandths).toBe(9990);
  });

  test("K2가 없어도 이 계정이 번호를 보고 넣은 공고는 값과 낙찰을 내고, 전국 규칙의 번호는 K2라고 말하지 않는다", async () => {
    const { read, june, store } = harness({ scored: [71n] });
    const given = [pastTicketOf(june[0]!.id, 72n, 9972, 1), pastTicketOf(june[0]!.id, 73n, 9998, 2, { method: "national-rule", basisSupplierPartyId: null })];
    store.tickets.push(...given);
    store.seenLines.push(seenLineOf(given[0]!, 72n), seenLineOf(given[1]!, null));
    const { values } = await read(all(june.slice(0, 2)));
    const shown = (index: number) => PARTIES.map((party) => values.get(replayKey(party, june[index]!.id))!);
    expect(shown(0).map((value) => value.state === "value" && value.modelId)).toEqual(["k2", "k2", "national"]);
    expect(shown(0).filter((value) => value.state === "value" && value.won).length).toBeLessThanOrEqual(1);
    expect(shown(1).slice(1)).toEqual([NOT_COMPUTED, NOT_COMPUTED]);
  });

  test("방식 줄(K2·V6·B0)은 업체를 따로 본 성적 그대로다", async () => {
    const { read, replay, june } = harness();
    const record = await read(all(june.slice(0, 1)));
    const plain = await replay.read({ supplierPartyIds: PARTIES, auctionAttemptIds: [june[0]!.id] }, new LongComputation());
    expect(record.unsplit.byParty.get(72n)!.rounds.get(june[0]!.id)).toEqual(plain.byParty.get(72n)!.rounds.get(june[0]!.id)!);
    expect(record.build).toEqual(BUILD);
  });

  test("계정에서 뺀 사업장이 받은 번호는 남은 사업장의 지난 값에 쓰지 않는다", async () => {
    const { read, june, store } = harness({ mine: [72n, 73n] });
    store.tickets.push(pastTicketOf(june[0]!.id, 71n, PAST_OWN_CELL, 1));
    const { values } = await read(all(june.slice(0, 1), [72n, 73n]));
    const without = harness({ mine: [72n, 73n] });
    expect(values).toEqual((await without.read(all(without.june.slice(0, 1), [72n, 73n]))).values);
  });

  test("다른 고객이 등록하고 번호를 받아도 지난 공고의 값과 낙찰 수가 달라지지 않는다", async () => {
    const before = harness({ mine: [71n, 72n] });
    const facts = all(before.june, [71n, 72n]);
    const { values } = await before.read(facts);
    // 73은 다른 계정의 사업장이고 같은 공고들에 넣었으며, 그 공고들에서 번호도 받았다.
    const after = harness({ mine: [71n, 72n], profiles: [elsewhere(73n, 5n)] });
    after.store.tickets.push(...after.june.map((auction) => pastTicketOf(auction.id, 73n, PAST_OWN_CELL, 1, { workspaceId: 5n })));
    expect((await after.read(facts)).values).toEqual(values);
  });

  test("다른 고객이 공고를 열어 내 사업장의 번호가 정해졌어도, 이 계정이 열지 않은 공고의 지난 값과 낙찰은 그대로다(#1594)", async () => {
    const before = harness();
    const facts = all(before.june);
    const { values } = await before.read(facts);
    const after = harness();
    const given = after.june.flatMap((auction) => PARTIES.map((party, index) => pastTicketOf(auction.id, party, 9961 + index * 7, index + 1)));
    after.store.tickets.push(...given);
    after.store.seenLines.push(...given.map((ticket) => seenLineOf(ticket, null, 5n)));
    expect((await after.read(facts)).values).toEqual(values);
  });

  test("이용권이 끝난 계정도 지난 공고의 값을 낸다", async () => {
    // 지난 공고는 계정의 등록 사업장만 보고 이용권을 묻지 않는다.
    const { read, june, store } = harness();
    const { values } = await read(all(june));
    for (const { id } of june) expect(new Set(PARTIES.map((party) => amountOf(values.get(replayKey(party, id))))).size).toBe(3);
    expect(store.calls.openings).toBe(0);
  });

  test("한 곳만 넣은 공고는 공고 사실을 읽지 않고 K2와 재생 성적의 낙찰 그대로다", async () => {
    for (const options of [{ mine: [72n] }, { entered: [72n] }]) {
      const { read, june, reader, store } = harness(options);
      const { values } = await read(all(june, [72n]));
      expect(new Set([...values.values()].map((value) => value.state === "value" && `${amountOf(value)} ${value.won} ${value.inSample}`)))
        .toEqual(new Set([`${K2_AMOUNT} true true`]));
      expect([reader.calls, store.pastCalls.tickets]).toEqual([{ notices: 0, lists: 0 }, 0]);
    }
  });

  test("첫 번호를 저장하기 전에 개찰한 공고에는 번호를 묻지 않는다", async () => {
    const { read, june, store } = harness({ entered: [72n] });
    const ticket = pastTicketOf(june[0]!.id, 72n, 9961, 1);
    store.tickets.push(ticket);
    store.seenLines.push(seenLineOf(ticket, 72n));
    store.firstAt = june[0]!.openedAt;
    expect(amountOf((await read([factOf(june[0]!, 72n)])).values.get(replayKey(72n, june[0]!.id)))).toBe(K2_AMOUNT);
    expect(store.pastCalls.tickets).toBe(0);
    store.firstAt = june[0]!.openedAt.subtract({ hours: 1 });
    expect(amountOf((await read([factOf(june[0]!, 72n)])).values.get(replayKey(72n, june[0]!.id)))).toBe("8964900.00");
  });

  test("값 목록이 아직 없는 업체가 섞여 있으면 겹치는 공고만 계산 전이고, 나머지 값은 그대로 나온다", async () => {
    const [together, second, ticketed] = pastAuctionsFrom("2026-06", 1, 3, PARTIES);
    const alone = { ...second!, entered: [72n] };
    const { read, reader, store } = harness({ june: [together!, alone, ticketed!] });
    reader.withoutList.add(72n);
    const given = PARTIES.map((party, index) => pastTicketOf(ticketed!.id, party, 9961 + index * 15, index + 1));
    store.tickets.push(...given);
    store.seenLines.push(...given.map((ticket, index) => seenLineOf(ticket, PARTIES[index]!)));
    const { values } = await read([...all([together!, ticketed!]), factOf(alone, 72n)]);
    const shown = (auction: PastAuction) => PARTIES.map((party) => values.get(replayKey(party, auction.id)));
    expect(shown(together!)).toEqual([NOT_COMPUTED, NOT_COMPUTED, NOT_COMPUTED]);
    expect(amountOf(values.get(replayKey(72n, alone.id)))).toBe(K2_AMOUNT);
    expect(shown(ticketed!).map(amountOf)).toEqual(["8964900.00", "8978400.00", "8991900.00"]);
  });

  test("하한 90%가 아닌 공고만 물으면 번호를 읽지 않는다", async () => {
    const { read, june, store, reader } = harness();
    const { values, splitRule } = await read([factOf(june[0]!, 71n, { floorRate: EIGHTY_EIGHT })]);
    expect(values.get(replayKey(71n, june[0]!.id))).toEqual({ state: "none", reason: "not-offered" });
    expect([store.calls.numbers, store.pastCalls, reader.calls.notices, splitRule]).toEqual([0, { tickets: 0, first: 0, seen: 0 }, 0, null]);
  });

  test("하한 90%가 아닌 공고가 섞여 있어도 그 공고는 드리지 않는 값이다", async () => {
    const { read, june } = harness();
    const { values } = await read([factOf(june[0]!, 71n, { floorRate: EIGHTY_EIGHT }), factOf(june[1]!, 71n)]);
    expect(values.get(replayKey(71n, june[0]!.id))).toEqual({ state: "none", reason: "not-offered" });
    expect(amountOf(values.get(replayKey(71n, june[1]!.id)))).not.toBe("none");
  });

  test("공고 사실이나 번호를 읽지 못하면 겹칠 수 있는 값을 내지 않고 실패한다", async () => {
    const { june, replay, store, read } = harness();
    const broken = new AccountReplayValues(replay, {
      snapshot: directSnapshot, businesses: { list: async () => PARTIES.map(business) }, tickets: store,
      past: { resolve: () => Promise.reject(new Error("core down")) },
    });
    await expect(read(all(june), broken)).rejects.toThrow("core down");
    store.firstTicketAt = () => Promise.reject(new Error("번호 실패"));
    await expect(read(all(june))).rejects.toThrow("번호 실패");
  });
});
