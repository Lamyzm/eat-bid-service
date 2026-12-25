import { describe, expect, test } from "bun:test";
import { fixedClock, Temporal } from "@eatbid/domain";

import { MemoryValueSplitStore, noticeAccountValues, splitAccountValues, unsplitAccountValues } from "../../../../../fixtures/account-values.fixture";
import { amountAccessGate } from "../../../../../fixtures/amount-access.fixture";
import { area, auction, board, learnedValues, linked, principal, rounds, run, runWith } from "../../../../../fixtures/get-my-bid-board.fixture";
import { accountLearnedFirm } from "../../../../../fixtures/learned-firm.fixture";
import { learnedReaderOf, marketRoundsOf } from "../../../../../fixtures/per-firm-readers";
import { valueReads } from "../../../../../fixtures/value-reads.fixture";
import { createUnitOfWork } from "../../../../platform/database/unit-of-work";
import { EffectRunner } from "../../../../platform/effect/effect-runner";
import type { RegisteredBusinessRecord } from "../../../account/application/account-repository";
import type { RegisteredBusinessReader } from "../../../account/application/registered-business-reader";
import { GetMyAuctionBidValues } from "../../application/auction-bid-values";
import { EMPTY_ITEM_HISTORY } from "../../application/bid-board-item-history-reader";
import { NO_BID_DISPLAY_LEDGER, type BidDisplayLedger } from "../../application/bid-display-ledger";
import type { AccountValueRecord } from "../../application/decide-business-value";
import { DecideLearnedPick } from "../../application/decide-learned-pick";
import { DecideMarketPick } from "../../application/decide-market-pick";
import { GetBusinessBidValue } from "../../application/get-business-bid-value";
import type { OpenAuctionReader } from "../../application/open-auction-reader";
import { ComputeNoticeValueRows } from "../../shared/notice-value/application/notice-value-rows";
import type { DecideAccountValues } from "../../shared/value-split/application/decide-account-values";
import { ReceiveAuctionValues } from "../../value-receipt/application/receive-auction-values";
import { GetMyNoticeValues } from "./get-my-notice-values";

const GIMHAE = area(15653n, "경남/김해시");
const notice = auction({ auctionAttemptId: 1n, eligibilityAreas: [GIMHAE] });
/** 계정당 사업장 열 곳이다. 하나는 지난 기록이 없고 하나는 원본 업체로 아직 이어지지 않았다. */
const businesses: readonly RegisteredBusinessRecord[] = Array.from({ length: 10 }, (_, index) => {
  const business = { ...linked(BigInt(101 + index)), businessNumber: String(9_000_000_100 + index) };
  return index === 9 ? { ...business, supplier: { kind: "unobserved" } } : business;
});
const ids = businesses.map((business) => business.registeredBusinessId);
const areas = ids.map((registeredBusinessId) => ({ registeredBusinessId, source: "past-bids" as const, areas: [GIMHAE] }));
const newStore = () => new MemoryValueSplitStore(new Map(businesses.map((business) => [business.registeredBusinessId, business.businessNumber])));

type Shown = ReadonlyMap<bigint, string>;
const amountOf = (value: AccountValueRecord) => value.kind === "value" ? value.position.amount.amount : value.kind;

/** 화면들이 함께 쓰는 재료다. 화면마다 재료가 다르면 값이 갈라져도 무엇 때문인지 모른다. */
function materials() {
  const clock = fixedClock(Temporal.Instant.from("2026-10-12T14:50:00Z"));
  const snapshot = createUnitOfWork({ transaction: (work) => work({ execute: async () => [] }) });
  const registrations: RegisteredBusinessReader = {
    find: async (_snapshot, input) => ({ kind: "found", business: businesses.find((entry) => entry.registeredBusinessId === input.registeredBusinessId)! }),
    list: async () => businesses,
  };
  const reader: OpenAuctionReader = {
    listOpen: async () => ({
      kind: "page",
      page: {
        auctions: [notice], nextCursor: null, sampleCount: 1, eligibilityMatchedCount: 1, eligibilityUnobservedCount: 0,
        snapshotLineage: null, orgSummaryLineage: null,
      },
    }),
  };
  const learned = new DecideLearnedPick(
    snapshot,
    accountLearnedFirm({ businesses }),
    learnedReaderOf({ read: async () => learnedValues }),
    new DecideMarketPick(snapshot, registrations, marketRoundsOf({ findRounds: async () => rounds }), clock, valueReads()),
    valueReads(),
  );
  return { clock, snapshot, registrations, reader, learned, access: amountAccessGate(), items: { read: async () => EMPTY_ITEM_HISTORY } };
}

const runner = new EffectRunner();

/** 계정의 사업장 모두가 `값 받기`를 누른 결과다. */
async function receiveAll(accountValues: DecideAccountValues): Promise<readonly string[]> {
  const { clock, reader, learned, access, items } = materials();
  const receipt = new ReceiveAuctionValues(reader, new ComputeNoticeValueRows(learned, access, items, accountValues), clock);
  const record = await runner.run(receipt.execute({ principal, auctionAttemptId: 1n, businessIds: ids }));
  return record.state === "open" ? record.businesses.map((business) => business.result) : [record.state];
}

function surfaces(accountValues: DecideAccountValues, ledger: BidDisplayLedger = NO_BID_DISPLAY_LEDGER): Readonly<Record<string, () => Promise<Shown>>> {
  const { clock, snapshot, registrations, reader, learned, access, items } = materials();
  const extension = new GetBusinessBidValue(snapshot, registrations, reader, learned, clock, ledger, access, accountValues);
  const notices = new GetMyNoticeValues(reader, new ComputeNoticeValueRows(learned, access, items, accountValues), ledger, clock);
  const detail = new GetMyAuctionBidValues(reader, learned, access, { read: async () => areas }, items, ledger, clock, accountValues);
  const list = (cells: boolean) => async () => {
    const subject = board({ auctions: [notice], businesses, learnedValues, businessAreas: areas, accountValues });
    const record = await runWith(subject, cells ? { businessCells: true } : { businessValues: true });
    if (record.state !== "confirmed") throw new Error("목록이 있어야 한다");
    const row = record.rows[0]!;
    return new Map(cells
      ? row.businessCells!.map((entry) => [entry.registeredBusinessId, entry.cell.kind === "value" ? amountOf(entry.cell.value) : entry.cell.kind])
      : row.businessValues!.map((entry) => [entry.registeredBusinessId, amountOf(entry.value)]));
  };
  return {
    "확장": async () => {
      const shown = new Map<bigint, string>();
      // 확장은 로그인한 사업장 하나씩 묻는다. 늦게 등록한 사업장부터 연다.
      for (const registeredBusinessId of [...ids].reverse()) {
        const record = await runner.run(extension.execute({ principal, registeredBusinessId, bidNo: notice.displayBidNo ?? "" }));
        if (record.state !== "valued") throw new Error("공고가 있어야 한다");
        shown.set(registeredBusinessId, amountOf(record.value));
      }
      return shown;
    },
    "넣을 공고 보이는 쪽": async () => {
      const record = await runner.run(notices.execute({ principal, auctionAttemptIds: [1n], businessIds: null, includeValueModels: false }));
      return new Map(record.rows[0]!.businesses.map((entry) =>
        [entry.registeredBusinessId, entry.cell.kind === "value" ? amountOf(entry.cell.value) : entry.cell.kind]));
    },
    "공고 상세": async () => {
      const record = await runner.run(detail.execute({ principal, auctionAttemptId: 1n }));
      if (record.state !== "open") throw new Error("열린 공고여야 한다");
      return new Map(record.cells.map((entry) => [entry.registeredBusinessId, entry.cell.kind === "value" ? amountOf(entry.cell.value) : entry.cell.kind]));
    },
    "넣을 공고 목록 칸": list(true),
    "넣을 공고 목록 값": list(false),
  };
}

const sorted = (shown: Shown) => [...shown].sort(([left], [right]) => Number(left - right));

describe("사업장끼리 나눈 값은 사이트와 확장에서 같다", () => {
  test("확장에서 연 사업장의 값은 나머지 네 자리에서도 같고 사업장 열 곳의 금액이 모두 다르다", async () => {
    const together = surfaces(splitAccountValues(newStore()));
    const expected = sorted(await together["확장"]!());
    expect(new Set(expected.map(([, amount]) => amount)).size).toBe(businesses.length);
    expect(expected.every(([, amount]) => /^\d+\.00$/u.test(amount))).toBe(true);
    for (const [name, show] of Object.entries(together)) expect([name, sorted(await show())]).toEqual([name, expected]);
  });

  test("공고를 열지 않은 네 자리는 값 대신 열지 않음을 내고 배정하지 않으며, 그 뒤에 연 사업장은 서로 다른 값을 받는다", async () => {
    const store = newStore();
    // 화면 장부에 업체 값이 남은 공고는 나누기를 켜기 전에 본 공고로 읽힌다. 목록이 남긴 줄이 그 판정을 흐리지 않아야 한다.
    const ledger: BidDisplayLedger = {
      record: async ({ entries }) => { for (const entry of entries) if (entry.supplierPartyId !== null) store.shown.add(entry.auctionAttemptId); },
    };
    const { 확장: extension, ...lists } = surfaces(splitAccountValues(store), ledger);
    for (const show of Object.values(lists)) expect(new Set((await show()).values())).toEqual(new Set(["not-opened"]));
    expect(store.assignments).toEqual([]);
    expect(new Set((await extension!()).values()).size).toBe(businesses.length);
  });

  test("공고 전체로 나누는 서버는 받기 전에 다섯 자리 모두 금액을 내지 않고, 받은 뒤에는 다섯 자리가 같은 값을 낸다", async () => {
    const store = newStore();
    const accountValues = noticeAccountValues(store);
    const { 확장: extension, ...lists } = surfaces(accountValues);
    for (const show of Object.values(lists)) expect(new Set((await show()).values())).toEqual(new Set(["not-opened"]));
    expect(new Set((await extension!()).values())).toEqual(new Set(["not-received"]));
    expect(store.assignments).toEqual([]);

    expect(new Set(await receiveAll(accountValues))).toEqual(new Set(["received"]));
    const expected = sorted(await extension!());
    expect(expected.every(([, amount]) => /^\d+\.00$/u.test(amount))).toBe(true);
    expect(new Set(expected.map(([, amount]) => amount)).size).toBe(businesses.length);
    for (const [name, show] of Object.entries(lists)) expect([name, sorted(await show())]).toEqual([name, expected]);
  });

  test("공고 전체로 나누는 서버는 사업장이 하나인 계정에도 업체 묶음의 맞춤, 아침 갱신, 옛 학습 칸을 내지 않는다", async () => {
    // 사업장이 하나면 이 세 칸이 곧 그 사업장의 값이다. 보이면 `값 받기`를 누르기 전에 값이 샌다.
    const solo = businesses.slice(0, 1);
    const shown = async (accountValues: DecideAccountValues) => {
      const subject = () => board({ auctions: [notice], businesses: solo, learnedValues, accountValues });
      const [record, learned] = [await run(subject(), null, true), await runWith(subject(), { learnedPick: true })];
      if (record.state !== "confirmed" || learned.state !== "confirmed") throw new Error("목록이 있어야 한다");
      return [record.rows[0]!.market?.result.state, record.habit?.kind, learned.rows[0]!.learnedPick === null];
    };
    expect(await shown(noticeAccountValues(newStore()))).toEqual(["not-applicable", undefined, true]);
    // 한 계정 안에서만 나누는 서버와 꺼진 서버는 사업장이 하나면 나눌 것이 없어 그대로 낸다.
    for (const accountValues of [splitAccountValues(newStore()), unsplitAccountValues()]) expect(await shown(accountValues)).toEqual(["applicable", "not-applicable", false]);
  });

  test("스위치가 꺼졌으면 다섯 자리가 모두 사업장의 원래 값을 내고 배정 저장소를 부르지 않는다", async () => {
    const opened = surfaces(unsplitAccountValues());
    const expected = sorted(await opened["확장"]!());
    expect(new Set(expected.slice(0, 9).map(([, amount]) => amount)).size).toBe(1);
    for (const show of Object.values(opened)) expect(sorted(await show())).toEqual(expected);
  });

  test("값을 나누는 계정에는 첫 사업장의 나누기 전 값을 내던 옛 학습 칸을 끄고, 스위치가 꺼졌으면 그대로 낸다", async () => {
    const learnedCell = async (accountValues: DecideAccountValues) => {
      const record = await runWith(board({ auctions: [notice], businesses, learnedValues, businessAreas: areas, accountValues }), { learnedPick: true });
      if (record.state !== "confirmed") throw new Error("목록이 있어야 한다");
      return [record.learned?.kind, record.rows[0]!.learnedPick === null];
    };
    expect(await learnedCell(splitAccountValues(newStore()))).toEqual(["off", true]);
    expect(await learnedCell(unsplitAccountValues())).toEqual(["on", false]);
  });
});
