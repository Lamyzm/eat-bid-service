import { describe, expect, test } from "bun:test";
import { fixedClock, Temporal } from "@eatbid/domain";

import { MemoryValueSplitStore, splitAccountValues, unsplitAccountValues } from "../../../../../fixtures/account-values.fixture";
import { amountAccessGate } from "../../../../../fixtures/amount-access.fixture";
import { area, auction, board, learnedValues, linked, principal, rounds, runWith } from "../../../../../fixtures/get-my-bid-board.fixture";
import { accountLearnedFirm } from "../../../../../fixtures/learned-firm.fixture";
import { learnedReaderOf, marketRoundsOf } from "../../../../../fixtures/per-firm-readers";
import { valueReads } from "../../../../../fixtures/value-reads.fixture";
import { createUnitOfWork } from "../../../../platform/database/unit-of-work";
import { EffectRunner } from "../../../../platform/effect/effect-runner";
import type { RegisteredBusinessRecord } from "../../../account/application/account-repository";
import type { RegisteredBusinessReader } from "../../../account/application/registered-business-reader";
import { GetMyAuctionBidValues } from "../../application/auction-bid-values";
import { EMPTY_ITEM_HISTORY } from "../../application/bid-board-item-history-reader";
import { NO_BID_DISPLAY_LEDGER } from "../../application/bid-display-ledger";
import type { BusinessValueRecord } from "../../application/decide-business-value";
import { DecideLearnedPick } from "../../application/decide-learned-pick";
import { DecideMarketPick } from "../../application/decide-market-pick";
import { GetBusinessBidValue } from "../../application/get-business-bid-value";
import type { OpenAuctionReader } from "../../application/open-auction-reader";
import type { DecideAccountValues } from "../../shared/value-split/application/decide-account-values";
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
const amountOf = (value: BusinessValueRecord) => value.kind === "value" ? value.position.amount.amount : value.kind;

function surfaces(accountValues: DecideAccountValues): Readonly<Record<string, () => Promise<Shown>>> {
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
  const access = amountAccessGate();
  const items = { read: async () => EMPTY_ITEM_HISTORY };
  const runner = new EffectRunner();
  const extension = new GetBusinessBidValue(snapshot, registrations, reader, learned, clock, NO_BID_DISPLAY_LEDGER, access, accountValues);
  const notices = new GetMyNoticeValues(reader, learned, access, items, NO_BID_DISPLAY_LEDGER, clock, accountValues);
  const detail = new GetMyAuctionBidValues(reader, learned, access, { read: async () => areas }, items, NO_BID_DISPLAY_LEDGER, clock, accountValues);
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
      // 확장은 로그인한 사업장 하나씩 묻는다. 늦게 등록한 사업장부터 물어도 배정이 달라지지 않아야 한다.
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
  test("어느 화면을 먼저 열어도 다섯 자리가 같은 값을 내고 사업장 열 곳의 금액이 모두 다르다", async () => {
    const names = Object.keys(surfaces(unsplitAccountValues()));
    const expected = sorted(await surfaces(splitAccountValues(newStore()))["확장"]!());
    expect(new Set(expected.map(([, amount]) => amount)).size).toBe(businesses.length);
    expect(expected.every(([, amount]) => /^\d+\.00$/u.test(amount))).toBe(true);
    // 화면마다 빈 배정에서 처음 연 값과, 한 배정에서 차례로 연 값을 모두 본다.
    const together = surfaces(splitAccountValues(newStore()));
    for (const name of names) {
      if (name !== "확장") expect([name, sorted(await surfaces(splitAccountValues(newStore()))[name]!())]).toEqual([name, expected]);
      expect([name, sorted(await together[name]!())]).toEqual([name, expected]);
    }
  });

  test("스위치가 꺼졌으면 다섯 자리가 모두 사업장의 원래 값을 내고 배정 저장소를 부르지 않는다", async () => {
    const opened = surfaces(unsplitAccountValues());
    const expected = sorted(await opened["확장"]!());
    expect(new Set(expected.slice(0, 9).map(([, amount]) => amount)).size).toBe(1);
    for (const show of Object.values(opened)) expect(sorted(await show())).toEqual(expected);
  });
});
