import { describe, expect, test } from "bun:test";
import { bidRate, canonicalDecimal, krw, Temporal } from "@eatbid/domain";

import { MemoryValueSplitStore, splitAccountValues, unsplitAccountValues } from "../../../../../../fixtures/account-values.fixture";
import { learnedModel } from "../../../../../../fixtures/get-my-bid-board.fixture";
import { firmRoundOf } from "../../../../../../fixtures/per-firm-readers";
import { valueReads } from "../../../../../../fixtures/value-reads.fixture";
import { businessValueFor, businessValueLedgerEntries, type AccountValueRecord } from "../../../application/decide-business-value";
import { decisionForBusiness, type LearnedPickDecision, type WorkspaceLearnedPick } from "../../../application/decide-learned-pick";
import { positionBids } from "../../../domain/bid-position-rule";
import { marketPickWindowOf } from "../../../application/decide-market-pick";
import { kstMonth } from "../../../domain/kst-month";
import { PLANNED_RATIO_DISTRIBUTION } from "../../../domain/planned-ratio-distribution-table";
import type { MarketRound } from "../../../domain/market-position-pick";
import type { ValueReadFailure } from "../../value-reads/application/value-reads";
import { SplitGain } from "../domain/split-gain";
import type { AccountValueAuction, DecideAccountValuesInput } from "./account-value-request";
import type { DecideAccountValues } from "./decide-account-values";
import { businessValueModelsFor } from "../../../application/value-models-cell";
import { selectValueModel } from "../../../domain/value-model-selection";

const NOW = Temporal.Instant.from("2026-12-06T01:00:00Z");
const NINETY = bidRate(canonicalDecimal("90.000", 3));
const won = (amount: string) => krw(canonicalDecimal(`${amount}.00`, 2));
/** 이번 달 맞춤의 최소 공고 수(70)를 넘긴 합성 회차다. */
const market = Array.from({ length: 80 }, (_, index) => firmRoundOf({
  competitorRatios: [0.991 + (index % 7) / 1000, 0.997 + (index % 5) / 2000, 1.003].map((ratio) => ratio.toFixed(6)),
} as unknown as MarketRound, index));

interface Shop {
  readonly id: bigint;
  /** 원본 업체다. null이면 아직 이어지지 않은 번호다. */
  readonly firm: bigint | null;
  /** 공고마다의 K2 칸이다. 없으면 자기 값이 없는 업체다. */
  readonly cell?: number;
  readonly unread?: boolean;
  readonly number?: string;
}

function decisionOf(shop: Shop, auctions: readonly bigint[]): LearnedPickDecision {
  return {
    kind: "on",
    supplierPartyId: shop.firm!,
    linked: true,
    values: shop.unread === true ? null : {
      valueBuild: { buildId: 900n, computedAt: NOW },
      byAuction: new Map(shop.cell === undefined ? [] : auctions.map((id) =>
        [id, { kind: "value" as const, multipleTenThousandths: shop.cell!, memoryRounds: 412, model: learnedModel }])),
    },
    fallback: {
      kind: "not-applicable", method: "market-position-pick" as never, window: marketPickWindowOf(kstMonth("2026-12")),
      reasons: ["market-rounds-below-minimum"], marketRounds: 3,
    },
  };
}

function accountOf(shops: readonly Shop[], auctions: readonly bigint[], options: { readonly roundsUnread?: boolean } = {}): WorkspaceLearnedPick {
  const linked = shops.filter((shop) => shop.firm !== null);
  return {
    businesses: shops.map((shop, index) => ({
      registeredBusinessId: shop.id, supplierPartyId: shop.firm, order: index + 1, businessNumber: shop.number ?? `90000000${shop.id}`,
    })),
    firms: new Map(linked.map((shop) => [shop.firm!, decisionOf(shop, auctions)])),
    rounds: options.roundsUnread === true ? null : new Map(linked.map((shop) => [shop.firm!, shop.cell === undefined ? market.slice(0, 3) : market])),
  };
}

function rowOf(auctionAttemptId: bigint, baseAmount = "1000000", floorRate = NINETY): AccountValueAuction {
  const auction = { auctionAttemptId, baseAmount: won(baseAmount), floorRate };
  return {
    auction,
    access: { kind: "granted" },
    rule: positionBids({ ...auction, participation: { bidCount: 12, observedAt: NOW }, deadlineAt: NOW.add({ hours: 5 }) }),
  };
}

const TEN: readonly Shop[] = Array.from({ length: 10 }, (_, index) => ({ id: BigInt(21 + index), firm: BigInt(501 + index), cell: 9956 }));
const storeOf = (shops: readonly Shop[]) => new MemoryValueSplitStore(new Map(shops.map((shop) => [shop.id, shop.number ?? `90000000${shop.id}`])));
const inputOf = (shops: readonly Shop[], rows: readonly AccountValueAuction[], overrides: Partial<DecideAccountValuesInput> = {}): DecideAccountValuesInput => ({
  workspaceId: 4n, asOf: NOW, valued: accountOf(shops, rows.map((row) => row.auction.auctionAttemptId)), rows,
  purpose: { kind: "open", businessIds: shops.map((shop) => shop.id) }, ...overrides,
});
const amountOf = (value: AccountValueRecord) => value.kind === "value" ? value.position.amount.amount : value.kind;
const NOT_READ = { kind: "not-computed", readFailed: true } as const;

describe("한 계정의 사업장 값 정하기", () => {
  test("스위치가 꺼졌으면 배정 저장소를 부르지 않고 사업장마다 원래 값을 그대로 낸다", async () => {
    const input = inputOf(TEN, [rowOf(1n)]);
    const values = await unsplitAccountValues().decide(input);
    for (const business of input.valued.businesses) {
      expect(values.of(1n, business.registeredBusinessId)).toEqual(businessValueFor({
        ...input.rows[0]!, business, learned: decisionForBusiness(input.valued, business),
      }));
    }
  });

  test("사업장 열 곳이 공고 스무 건에서 모두 서로 다른 금액을 받고 첫 값은 모델이 고른 값이다", async () => {
    const auctions = Array.from({ length: 20 }, (_, index) => BigInt(1000 + index));
    const store = storeOf(TEN);
    const values = await splitAccountValues(store).decide(inputOf(TEN, auctions.map((id, index) => rowOf(id, String(150_000 + index * 977_001)))));
    for (const id of auctions) {
      const shown = TEN.map((shop) => amountOf(values.of(id, shop.id)));
      expect(new Set(shown).size).toBe(TEN.length);
      expect(store.assignments.find((assignment) => assignment.auctionAttemptId === id)).toMatchObject({ reason: "own", cell: 9956, method: "learned" });
    }
    const firstAuction = store.assignments.filter((assignment) => assignment.auctionAttemptId === auctions[0]!);
    expect(firstAuction.map((assignment) => assignment.sequence)).toEqual(TEN.map((_, index) => index + 1));
    expect(store.calls.append).toBe(1);
  });

  test("최근 1년 그 지역·품목에 넣은 사업장이 첫 값을 받고, 이어지지 않은 사업장은 뒤 번호를 받는다", async () => {
    const shops: readonly Shop[] = [...TEN.slice(0, 5), { id: 40n, firm: null }];
    const auctions = [1n, 2n, 3n, 4n, 5n, 6n];
    const store = storeOf(shops);
    for (const id of auctions) store.recent.set(id, new Set([503n, 505n]));
    await splitAccountValues(store).decide(inputOf(shops, auctions.map((id) => rowOf(id))));
    for (const id of auctions) {
      const order = store.assignments.filter((assignment) => assignment.auctionAttemptId === id).map((assignment) => assignment.registeredBusinessId);
      expect(new Set(order.slice(0, 2))).toEqual(new Set([23n, 25n]));
      expect(order).toHaveLength(shops.length);
    }
  });

  test("지난 투찰은 배정하는 시각 앞 1년만 새로 배정할 공고에 대해 읽고, 배정한 뒤에 바뀌어도 번호는 그대로다", async () => {
    const store = storeOf(TEN);
    const account = splitAccountValues(store);
    const first = await account.decide(inputOf(TEN, [rowOf(1n)]));
    expect(store.recentQueries).toEqual([{
      auctionAttemptIds: [1n], supplierPartyIds: TEN.map((shop) => shop.firm!),
      openedFrom: Temporal.Instant.from("2025-12-06T01:00:00Z"), openedBefore: NOW,
    }]);
    store.recent.set(1n, new Set([510n]));
    const again = await account.decide(inputOf(TEN, [rowOf(1n), rowOf(2n)], { asOf: NOW.add({ hours: 24 * 30 }) }));
    expect(store.recentQueries.slice(1).map((query) => query.auctionAttemptIds)).toEqual([[2n]]);
    for (const shop of TEN) expect(amountOf(again.of(1n, shop.id))).toBe(amountOf(first.of(1n, shop.id)));
  });

  test("사업장이 하나면 지난 투찰을 읽지 않는다", async () => {
    const store = storeOf(TEN.slice(0, 1));
    await splitAccountValues(store).decide(inputOf(TEN.slice(0, 1), [rowOf(1n)]));
    expect(store.recentQueries).toEqual([]);
  });

  test("같은 공고를 다시 물으면 모델 값이 바뀌었어도 처음 배정한 값이고 새로 쓰지 않는다", async () => {
    const store = storeOf(TEN);
    const first = await splitAccountValues(store).decide(inputOf(TEN, [rowOf(1n)]));
    const recalculated = TEN.map((shop) => ({ ...shop, cell: 9911 }));
    const second = await splitAccountValues(store).decide(inputOf(recalculated, [rowOf(1n)]));
    for (const shop of TEN) expect(amountOf(second.of(1n, shop.id))).toBe(amountOf(first.of(1n, shop.id)));
    expect(store.calls).toMatchObject({ lock: 1, append: 1 });
  });

  test("이미 배정한 공고는 뒤에 재료를 읽지 못해도 배정한 값을 낸다", async () => {
    const store = storeOf(TEN);
    const first = await splitAccountValues(store).decide(inputOf(TEN, [rowOf(1n)]));
    const unread = TEN.map((shop) => ({ ...shop, unread: true }));
    const second = await splitAccountValues(store).decide(inputOf(unread, [rowOf(1n)]));
    expect(TEN.map((shop) => amountOf(second.of(1n, shop.id)))).toEqual(TEN.map((shop) => amountOf(first.of(1n, shop.id))));
  });

  test("나중에 등록한 사업장은 다음 값을 받고 먼저 있던 사업장의 값은 그대로다", async () => {
    const store = storeOf(TEN);
    const before = await splitAccountValues(store).decide(inputOf(TEN.slice(0, 3), [rowOf(1n)]));
    const after = await splitAccountValues(store).decide(inputOf(TEN.slice(0, 4), [rowOf(1n)]));
    const earlier = TEN.slice(0, 3).map((shop) => amountOf(before.of(1n, shop.id)));
    expect(TEN.slice(0, 3).map((shop) => amountOf(after.of(1n, shop.id)))).toEqual(earlier);
    expect(earlier).not.toContain(amountOf(after.of(1n, TEN[3]!.id)));
    expect(store.assignments.at(-1)).toMatchObject({ registeredBusinessId: TEN[3]!.id, sequence: 4 });
  });

  test("빠진 사업장이 쓴 금액은 새 사업장에 주지 않고 같은 번호로 다시 등록하면 전에 받은 값이다", async () => {
    const store = storeOf(TEN);
    const before = await splitAccountValues(store).decide(inputOf(TEN.slice(0, 2), [rowOf(1n)]));
    const returned: Shop = { id: 77n, firm: TEN[1]!.firm, cell: 9956, number: store.numbers.get(TEN[1]!.id)! };
    const newcomer = TEN[5]!;
    const after = await splitAccountValues(store).decide(inputOf([TEN[0]!, newcomer], [rowOf(1n)]));
    const left = amountOf(before.of(1n, TEN[1]!.id));
    expect(amountOf(after.of(1n, newcomer.id))).not.toBe(left);
    const again = await splitAccountValues(store).decide(inputOf([TEN[0]!, newcomer, returned], [rowOf(1n)]));
    expect(amountOf(again.of(1n, 77n))).toBe(left);
  });

  test("기초금액이 정정되면 같은 배수로 금액만 다시 만든다", async () => {
    const store = storeOf(TEN);
    await splitAccountValues(store).decide(inputOf(TEN, [rowOf(1n, "1000000")]));
    await splitAccountValues(store).decide(inputOf(TEN, [rowOf(1n, "2000000")]));
    const cells = (base: string) => TEN.map((shop) =>
      store.assignments.find((entry) => entry.registeredBusinessId === shop.id && entry.baseAmount.amount === `${base}.00`)!.cell);
    expect(cells("2000000")).toEqual(cells("1000000"));
    expect(store.assignments.filter((entry) => entry.baseAmount.amount === "2000000.00").every((entry) => entry.reason === "carried")).toBe(true);
  });

  test("기초금액이 정정된 뒤에도 빠진 사업장의 배수는 비워 두고 다시 등록하면 돌려준다", async () => {
    const store = storeOf(TEN);
    const [stays, leaves, newcomer] = [TEN[0]!, TEN[1]!, TEN[5]!];
    await splitAccountValues(store).decide(inputOf([stays, leaves], [rowOf(1n)]));
    const cellFor = (id: bigint, base: string) => store.assignments.find((entry) => entry.registeredBusinessId === id && entry.baseAmount.amount === base)?.cell;
    await splitAccountValues(store).decide(inputOf([stays, newcomer], [rowOf(1n, "2000000")]));
    expect(cellFor(newcomer.id, "2000000.00")).not.toBe(cellFor(leaves.id, "1000000.00"));
    await splitAccountValues(store).decide(inputOf([stays, newcomer, leaves], [rowOf(1n, "2000000")]));
    expect(cellFor(leaves.id, "2000000.00")).toBe(cellFor(leaves.id, "1000000.00"));
  });

  test("같은 사업자번호가 다른 계정에서 받은 값은 이어받고, 그 계정에 있는 다른 업체의 값은 읽지 않는다", async () => {
    const store = storeOf(TEN);
    const same: Shop = { id: 88n, firm: TEN[2]!.firm, cell: 9956, number: store.numbers.get(TEN[2]!.id)! };
    const rival: Shop = { id: 89n, firm: 589n, cell: 9956, number: "8000000001" };
    store.numbers.set(88n, same.number!).set(89n, rival.number!);
    const theirs = splitAccountValues(store);
    await theirs.decide(inputOf([rival, same], [rowOf(1n)], { workspaceId: 5n, purpose: { kind: "open", businessIds: [89n] } }));
    const taken = await theirs.decide(inputOf([rival, same], [rowOf(1n)], { workspaceId: 5n, purpose: { kind: "open", businessIds: [88n] } }));
    const mine = await splitAccountValues(store).decide(inputOf(TEN, [rowOf(1n)]));
    expect(amountOf(mine.of(1n, TEN[2]!.id))).toBe(amountOf(taken.of(1n, 88n)));
    expect(store.assignments.find((entry) => entry.workspaceId === 4n && entry.registeredBusinessId === TEN[2]!.id)).toMatchObject({ reason: "carried", sequence: 1 });
    expect(new Set(TEN.map((shop) => amountOf(mine.of(1n, shop.id)))).size).toBe(TEN.length);
    const state = await store.read({} as never, { workspaceId: 4n, businessNumbers: [same.number!], auctionAttemptIds: [1n] });
    expect(state.elsewhere.map((entry) => entry.registeredBusinessId)).toEqual([88n]);
  });

  test("이어받을 값이 이 계정에 이미 나간 금액과 같으면 새로 고른다", async () => {
    const store = storeOf(TEN);
    const same: Shop = { id: 88n, firm: TEN[2]!.firm, cell: 9956, number: store.numbers.get(TEN[2]!.id)! };
    store.numbers.set(88n, same.number!);
    await splitAccountValues(store).decide(inputOf([same], [rowOf(1n)], { workspaceId: 5n }));
    const account = splitAccountValues(store);
    const first = await account.decide(inputOf(TEN, [rowOf(1n)], { purpose: { kind: "open", businessIds: [21n] } }));
    const third = await account.decide(inputOf(TEN, [rowOf(1n)], { purpose: { kind: "open", businessIds: [23n] } }));
    expect(amountOf(third.of(1n, 23n))).not.toBe(amountOf(first.of(1n, 21n)));
    expect(store.assignments.at(-1)).toMatchObject({ registeredBusinessId: 23n, reason: "next", sequence: 2 });
  });

  test("사업장이 하나인 계정의 목록 값은 공고를 열었을 때의 값과 같고, 목록은 남기지 않는다", async () => {
    const only = TEN[2]!;
    const rows = [rowOf(1n), rowOf(2n)];
    const store = storeOf(TEN);
    store.numbers.set(88n, store.numbers.get(only.id)!);
    // 공고 1은 같은 사업자번호가 다른 계정에서 다른 모델 값으로 먼저 열었다.
    await splitAccountValues(store).decide(inputOf([{ ...only, id: 88n, cell: 9930, number: store.numbers.get(only.id)! }], [rowOf(1n)], { workspaceId: 5n }));
    const account = splitAccountValues(store);
    const listed = await account.decide(inputOf([only], rows, { purpose: { kind: "list" } }));
    expect(store.assignments).toHaveLength(1);
    const opened = await account.decide(inputOf([only], rows));
    expect(rows.map((row) => amountOf(listed.of(row.auction.auctionAttemptId, only.id))))
      .toEqual(rows.map((row) => amountOf(opened.of(row.auction.auctionAttemptId, only.id))));
    expect(store.assignments.slice(1).map((entry) => entry.cell)).toEqual([9930, 9956]);
  });

  test("공고를 연 사업장만 배정하고, 나중에 연 사업장은 그 위의 다음 값을 받으며 먼저 연 값은 그대로다", async () => {
    const store = storeOf(TEN);
    const account = splitAccountValues(store);
    const open = (id: bigint) => account.decide(inputOf(TEN, [rowOf(1n)], { purpose: { kind: "open", businessIds: [id] } }));
    const first = await open(27n);
    expect(store.assignments).toMatchObject([{ registeredBusinessId: 27n, sequence: 1, reason: "own", cell: 9956 }]);
    const second = await open(22n);
    expect(store.assignments.slice(1)).toMatchObject([{ registeredBusinessId: 22n, sequence: 2, reason: "next", basisSupplierPartyId: 507n }]);
    expect(amountOf(second.of(1n, 27n))).toBe(amountOf(first.of(1n, 27n)));
    expect(amountOf(second.of(1n, 22n))).not.toBe(amountOf(first.of(1n, 27n)));
  });

  test("받은 값과 첫 번째로 받았을 값의 기대 낙찰을 그 업체의 회차로 함께 남기고, 회차가 모자라면 비워 둔다", async () => {
    const shops: Shop[] = [TEN[0]!, TEN[1]!, { id: 40n, firm: 540n }];
    const store = storeOf(shops);
    await splitAccountValues(store).decide(inputOf(shops, [rowOf(1n)]));
    const gain = new SplitGain(market, PLANNED_RATIO_DISTRIBUTION);
    const cells = store.assignments.map((assignment) => assignment.cell);
    for (const { registeredBusinessId, cell, expectation } of store.assignments) {
      if (registeredBusinessId === 40n) {
        expect(expectation).toMatchObject({ winRatio: null, firstWinRatio: null, roundCount: null });
        expect(expectation.firstCell).not.toBeNull();
        continue;
      }
      expect(Number(expectation.winRatio)).toBeCloseTo(gain.winRatio(cell, cells)!, 7);
      expect(Number(expectation.firstWinRatio)).toBeCloseTo(gain.winRatio(9956, [])!, 7);
      expect(expectation).toMatchObject({ firstCell: 9956, roundCount: market.length });
    }
  });

  test("사업장이 하나인 계정은 전에 본 공고도 열면 지금 보이는 값 그대로 남긴다", async () => {
    const store = storeOf(TEN.slice(0, 1));
    store.shown.add(1n);
    const values = await splitAccountValues(store).decide(inputOf(TEN.slice(0, 1), [rowOf(1n)]));
    expect(store.assignments).toMatchObject([{ reason: "own", cell: 9956 }]);
    expect(amountOf(values.of(1n, 21n))).toBe(store.assignments[0]!.amount.amount);
  });

  test("잠그는 사이 다른 요청이 먼저 배정했으면 그 배정을 쓴다", async () => {
    const store = storeOf(TEN);
    const other = storeOf(TEN);
    const theirs = await splitAccountValues(other).decide(inputOf(TEN.map((shop) => ({ ...shop, cell: 9930 })), [rowOf(1n)]));
    store.beforeLock = () => { store.assignments.push(...other.assignments); };
    const mine = await splitAccountValues(store).decide(inputOf(TEN, [rowOf(1n)]));
    expect(TEN.map((shop) => amountOf(mine.of(1n, shop.id)))).toEqual(TEN.map((shop) => amountOf(theirs.of(1n, shop.id))));
    expect(store.calls.append).toBe(0);
  });

  test("한 사업장이라도 자기 값을 읽지 못하면 배정하지 않고 모두 읽지 못함으로 닫는다", async () => {
    const store = storeOf(TEN);
    const shops = [TEN[0]!, { ...TEN[1]!, unread: true }];
    const values = await splitAccountValues(store).decide(inputOf(shops, [rowOf(1n)]));
    expect(shops.map((shop) => values.of(1n, shop.id))).toEqual([NOT_READ, NOT_READ]);
    expect(store.assignments).toEqual([]);
  });

  test("시장 회차를 읽지 못했으면 사업장이 둘 이상일 때만 닫는다", async () => {
    const store = storeOf(TEN);
    const pair = TEN.slice(0, 2);
    const values = await splitAccountValues(store).decide(inputOf(pair, [rowOf(1n)], { valued: accountOf(pair, [1n], { roundsUnread: true }) }));
    expect(pair.map((shop) => values.of(1n, shop.id))).toEqual([NOT_READ, NOT_READ]);
    const single = TEN.slice(0, 1);
    const alone = await splitAccountValues(store).decide(inputOf(single, [rowOf(2n)], { valued: accountOf(single, [2n], { roundsUnread: true }) }));
    expect(alone.of(2n, single[0]!.id)).toMatchObject({ kind: "value", method: "learned" });
  });

  test("배정 기록을 읽거나 쓰지 못하면 값을 내지 않고 까닭을 남긴다", async () => {
    const failures: ValueReadFailure[] = [];
    const store = storeOf(TEN);
    store.append = () => Promise.reject(new Error("쓰기 실패"));
    const values = await splitAccountValues(store, valueReads({ failures, isTransient: () => false })).decide(inputOf(TEN, [rowOf(1n)]));
    expect(TEN.every((shop) => Bun.deepEquals(values.of(1n, shop.id), NOT_READ))).toBe(true);
    expect(failures).toMatchObject([{ source: "split", outcome: "failed" }]);
  });

  test("기록이 없는 사업장과 아직 이어지지 않은 번호도 형제 사업장의 회차로 고른 다른 값을 받는다", async () => {
    const shops: Shop[] = [TEN[0]!, { id: 40n, firm: 540n }, { id: 41n, firm: null }];
    const store = storeOf(shops);
    const input = inputOf(shops, [rowOf(1n)]);
    const values = await splitAccountValues(store).decide(input);
    expect(new Set(shops.map((shop) => amountOf(values.of(1n, shop.id)))).size).toBe(3);
    expect(store.assignments.slice(1)).toMatchObject([
      { reason: "next", method: "market-pick", basisSupplierPartyId: TEN[0]!.firm! },
      { reason: "next", method: "market-pick", basisSupplierPartyId: TEN[0]!.firm! },
    ]);
    // 이어지지 않은 번호의 값은 계정 줄로 남기지 않는다. 남기면 계정 전체에 보인 값으로 읽힌다.
    const entries = businessValueLedgerEntries(input.rows[0]!.auction, input.rows[0]!.rule, shops.map((shop) => values.of(1n, shop.id)));
    expect(entries.map((entry) => entry.supplierPartyId)).toEqual([TEN[0]!.firm, 540n]);
  });

  test("기록이 없는 사업장뿐이면 전국 규칙 값에서 시작해 서로 다른 값을 받는다", async () => {
    const shops: Shop[] = Array.from({ length: 6 }, (_, index) => ({ id: BigInt(60 + index), firm: null }));
    const store = storeOf(shops);
    const values = await splitAccountValues(store).decide(inputOf(shops, [rowOf(1n)]));
    expect(new Set(shops.map((shop) => amountOf(values.of(1n, shop.id)))).size).toBe(6);
    expect(store.assignments.every((entry) => entry.method === "national-rule")).toBe(true);
    expect(store.assignments.filter((entry) => entry.reason === "own")).toHaveLength(1);
  });

  test("자기 값이 있는 사업장이 회차가 모자라 전국 규칙 칸을 받으면 나눈 값으로 적는다", async () => {
    const pair = TEN.slice(0, 2);
    const store = storeOf(pair);
    const valued = accountOf(pair, [1n]);
    await splitAccountValues(store).decide(inputOf(pair, [rowOf(1n)], { valued: { ...valued, rounds: new Map(pair.map((shop) => [shop.firm!, market.slice(0, 3)])) } }));
    expect(store.assignments[1]).toMatchObject({ reason: "next", method: "learned", methodVersion: expect.stringContaining("+split-1"), basisSupplierPartyId: null });
  });

  test("하한 90%가 아니거나 이용권이 없는 공고는 배정하지 않고 원래 칸을 낸다", async () => {
    const store = storeOf(TEN);
    const values = await splitAccountValues(store).decide(inputOf(TEN, [
      rowOf(1n, "1000000", bidRate(canonicalDecimal("88.000", 3))),
      { ...rowOf(2n), access: { kind: "withheld", reason: "no-seat" } },
    ]));
    expect([values.of(1n, 21n), values.of(2n, 21n)]).toEqual([{ kind: "not-offered" }, { kind: "no-pass" }]);
    expect(store.calls).toEqual({ read: 0, lock: 0, append: 0 });
  });

  test("나누기를 켜기 전에 이미 업체 값을 본 공고는 원래 값을 그대로 둔다", async () => {
    const store = storeOf(TEN);
    store.shown.add(1n);
    const values = await splitAccountValues(store).decide(inputOf(TEN, [rowOf(1n), rowOf(2n)]));
    expect(new Set(TEN.map((shop) => amountOf(values.of(1n, shop.id)))).size).toBe(1);
    expect(new Set(TEN.map((shop) => amountOf(values.of(2n, shop.id)))).size).toBe(TEN.length);
  });

  test("목록은 연 사업장에만 배정한 값을 내고 나머지는 열지 않음으로 내며 기록하지 않는다", async () => {
    const store = storeOf(TEN);
    const account = splitAccountValues(store);
    const assigned = await account.decide(inputOf(TEN, [rowOf(1n)], { purpose: { kind: "open", businessIds: [21n] } }));
    const listed = await account.decide(inputOf(TEN, [rowOf(1n), rowOf(2n)], { purpose: { kind: "list" } }));
    expect(listed.of(1n, 21n)).toEqual(assigned.of(1n, 21n));
    for (const shop of TEN.slice(1)) expect(listed.of(1n, shop.id)).toEqual({ kind: "not-opened" });
    for (const shop of TEN) expect(listed.of(2n, shop.id)).toEqual({ kind: "not-opened" });
    expect(store.calls.append).toBe(1);
  });

  test("목록에서 값이 없는 공고는 열지 않음이 아니라 원래 까닭을 낸다", async () => {
    const unread = TEN.map((shop) => ({ ...shop, unread: true }));
    const listed = await splitAccountValues(storeOf(TEN)).decide(inputOf(unread, [rowOf(1n)], { purpose: { kind: "list" } }));
    expect(listed.of(1n, 21n)).toEqual(NOT_READ);
  });

  test("마감 뒤에 보면 배정한 사업장은 그 값, 나머지는 원래 받을 값이고 기록하지 않는다", async () => {
    const store = storeOf(TEN);
    const account = splitAccountValues(store);
    const assigned = await account.decide(inputOf(TEN, [rowOf(1n)], { purpose: { kind: "open", businessIds: [21n] } }));
    const closed = await account.decide(inputOf(TEN, [rowOf(1n)], { purpose: { kind: "closed" } }));
    expect(closed.of(1n, 21n)).toEqual(assigned.of(1n, 21n));
    expect(closed.of(1n, 22n)).toMatchObject({ kind: "value", method: "learned", source: { kind: "learned-firm" } });
    expect(store.assignments).toHaveLength(1);
  });

  test("기초금액이 정정된 뒤 다른 사업장이 먼저 열어도 전에 받은 배수를 가져가지 않고, 목록은 그 배수로 만든 금액을 보인다", async () => {
    const store = storeOf(TEN);
    const account = splitAccountValues(store);
    const open = (id: bigint, base: string) => account.decide(inputOf(TEN, [rowOf(1n, base)], { purpose: { kind: "open", businessIds: [id] } }));
    await open(21n, "1000000");
    await open(22n, "2000000");
    const listed = await account.decide(inputOf(TEN, [rowOf(1n, "2000000")], { purpose: { kind: "list" } }));
    const reopened = await open(21n, "2000000");
    const cells = store.assignments.map((entry) => [entry.registeredBusinessId, entry.baseAmount.amount, entry.cell] as const);
    expect(cells[0]![2]).toBe(9956);
    expect(cells[1]![2]).not.toBe(9956);
    expect(cells[2]!.map(String)).toEqual(["21", "2000000.00", "9956"]);
    expect(amountOf(listed.of(1n, 21n))).toBe(amountOf(reopened.of(1n, 21n)));
  });

  test("정정된 공고에서 전에 배정한 배수가 있는데 회차를 읽지 못하면 배정하지 않는다", async () => {
    const store = storeOf(TEN);
    await splitAccountValues(store).decide(inputOf(TEN.slice(0, 1), [rowOf(1n)]));
    const input = inputOf(TEN, [rowOf(1n, "2000000")], { purpose: { kind: "open", businessIds: [22n] } });
    const values = await splitAccountValues(store).decide({ ...input, valued: accountOf(TEN, [1n], { roundsUnread: true }) });
    expect(values.of(1n, 22n)).toEqual(NOT_READ);
    expect(store.assignments).toHaveLength(1);
  });
});

describe("원래 값이 없는 사업장과 첫 값의 주인", () => {
  test("원래 값이 없는 사업장은 형제보다 먼저 열든 나중에 열든 값이 없고, 목록도 같은 까닭을 낸다", async () => {
    const shops: readonly Shop[] = [TEN[0]!, { id: 40n, firm: null }];
    const row: AccountValueAuction = { ...rowOf(1n), rule: null };
    const store = storeOf(shops);
    const account = splitAccountValues(store);
    const ask = async (purpose: DecideAccountValuesInput["purpose"]) => (await account.decide(inputOf(shops, [row], { purpose }))).of(1n, 40n).kind;
    const before = await ask({ kind: "open", businessIds: [40n] });
    await account.decide(inputOf(shops, [row], { purpose: { kind: "open", businessIds: [21n] } }));
    expect(before).toBe("not-computed");
    expect([await ask({ kind: "open", businessIds: [40n] }), await ask({ kind: "list" })]).toEqual([before, before]);
    expect(store.assignments.map((entry) => entry.registeredBusinessId)).toEqual([21n]);
  });

  test("첫 값을 받은 사업장이 새 번호로 다시 등록돼도 그 업체의 회차로 다음 값을 고른다", async () => {
    const [first, second] = [TEN[0]!, TEN[1]!];
    const again: Shop = { ...first, id: 95n, number: `90000000${first.id}` };
    const auctions = Array.from({ length: 20 }, (_, index) => BigInt(index + 1));
    const store = storeOf([first, second, again]);
    const account = splitAccountValues(store);
    await account.decide(inputOf([first, second], auctions.map((id) => rowOf(id)), { purpose: { kind: "open", businessIds: [first.id] } }));
    await account.decide(inputOf([second, again], auctions.map((id) => rowOf(id)), { purpose: { kind: "open", businessIds: [second.id] } }));
    const next = store.assignments.filter((entry) => entry.registeredBusinessId === second.id);
    expect(next).toHaveLength(auctions.length);
    expect(new Set(next.map((entry) => entry.basisSupplierPartyId))).toEqual(new Set([first.firm]));
  });
});

describe("나눈 공고의 값 모델 줄", () => {
  const selection = selectValueModel([], kstMonth("2026-12"));
  /** 선정과 모델 줄을 낼 수 있는 계정이다. 선정 모델은 성적이 없을 때의 기본인 K2다. */
  const withModels = (input: DecideAccountValuesInput): DecideAccountValuesInput => ({
    ...input,
    valued: { ...input.valued, firms: new Map([...input.valued.firms].map(([firm, decision]) => [firm, decision.kind === "off" ? decision : {
      ...decision, models: { selection: { selection, score: null, asOf: NOW }, segment: null } as never,
    }])) },
  });
  const linesOf = async (account: DecideAccountValues, input: DecideAccountValuesInput) => {
    const values = await account.decide(input);
    return businessValueModelsFor(input.valued, input.rows[0]!.auction, input.rows[0]!.access, values).map((entry) => ({
      shown: amountOf(values.of(1n, entry.registeredBusinessId)),
      k2: entry.cell.models.find((line) => line.modelId === "k2")!.value?.amount.amount as string | undefined ?? null,
    }));
  };

  test("값을 낸 모델의 줄은 배정한 값이고, 나누지 않으면 모델이 낸 값 그대로다", async () => {
    const input = withModels(inputOf(TEN.slice(0, 2), [rowOf(1n)]));
    const split = await linesOf(splitAccountValues(storeOf(TEN)), input);
    expect(new Set(split.map((line) => line.shown)).size).toBe(2);
    for (const line of split) expect(line.k2).toBe(line.shown);
    const plain = await linesOf(unsplitAccountValues(), input);
    expect(new Set(plain.map((line) => line.k2)).size).toBe(1);
  });

  test("배정을 쓰지 못했거나 열지 않은 공고는 모델 줄에도 나누기 전 금액을 내지 않는다", async () => {
    const input = withModels(inputOf(TEN.slice(0, 2), [rowOf(1n)]));
    const broken = storeOf(TEN);
    broken.append = () => Promise.reject(new Error("쓰지 못함"));
    expect(await linesOf(splitAccountValues(broken), input)).toEqual([{ shown: "not-computed", k2: null }, { shown: "not-computed", k2: null }]);
    expect(await linesOf(splitAccountValues(storeOf(TEN)), { ...input, purpose: { kind: "list" } }))
      .toEqual([{ shown: "not-opened", k2: null }, { shown: "not-opened", k2: null }]);
  });

  test("전국 규칙 값을 배정한 뒤 학습 값이 오면 선정 줄을 비워 큰 값과 다른 금액을 보이지 않는다", async () => {
    const account = splitAccountValues(storeOf(TEN));
    const pair = TEN.slice(0, 2);
    const first = await account.decide(inputOf(pair.map((shop) => ({ id: shop.id, firm: shop.firm })), [rowOf(1n)]));
    const later = await linesOf(account, withModels(inputOf(pair, [rowOf(1n)])));
    expect(later).toEqual(pair.map((shop) => ({ shown: amountOf(first.of(1n, shop.id)), k2: null })));
  });
});
