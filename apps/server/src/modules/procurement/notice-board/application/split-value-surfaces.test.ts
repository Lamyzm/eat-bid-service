import { describe, expect, test } from "bun:test";

import { MemoryValueSplitStore, splitAccountValues, unsplitAccountValues } from "../../../../../fixtures/account-values.fixture";
import { board, learnedValues, runWith } from "../../../../../fixtures/get-my-bid-board.fixture";
import { areas, businesses, notice, sorted, surfaces } from "../../../../../fixtures/value-surfaces.fixture";
import type { BidDisplayLedger } from "../../application/bid-display-ledger";
import type { DecideAccountValues } from "../../shared/value-split/application/decide-account-values";

const newStore = () => new MemoryValueSplitStore(new Map(businesses.map((business) => [business.registeredBusinessId, business.businessNumber])));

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
    // 값이 있는지만 묻는 조회도 열지 않음을 내고 배정하지 않는다(#1546).
    const states = await surfaces(splitAccountValues(store), ledger, "states")["넣을 공고 보이는 쪽"]!();
    expect(new Set(states.values())).toEqual(new Set(["not-opened"]));
    expect(store.assignments).toEqual([]);
    expect(new Set((await extension!()).values()).size).toBe(businesses.length);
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
