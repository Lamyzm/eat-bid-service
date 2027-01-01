import { describe, expect, test } from "bun:test";
import { Temporal } from "@eatbid/domain";

import { board, learnedValues, linked, runWith } from "../../../../../fixtures/get-my-bid-board.fixture";
import { AREA, AREA_CODE, bidsOf, listOf, MemoryTicketStore, profileOf, ticketAccountValues, type TicketShop } from "../../../../../fixtures/ticket-values.fixture";
import { areas, businesses, notice, sorted, surfaces, type Shown } from "../../../../../fixtures/value-surfaces.fixture";
import type { BidDisplayLedger } from "../../application/bid-display-ledger";

const shops = businesses.map((business): TicketShop => ({
  id: business.registeredBusinessId, number: business.businessNumber,
  firm: business.supplier.kind === "linked" ? business.supplier.supplierPartyId : null,
}));

/** 아홉 곳은 K2가 있고, 원본 업체로 이어지지 않은 한 곳은 없다. */
function newStore(): MemoryTicketStore {
  const store = new MemoryTicketStore(shops.map((shop) => profileOf([shop])));
  store.notices.set(1n, { postedAt: Temporal.Instant.from("2026-10-11T03:00:00Z"), areaIds: [AREA], areaCodes: [AREA_CODE], itemIds: [] });
  shops.forEach((shop, index) => {
    if (shop.firm === null) return;
    store.lists.set(shop.firm, listOf(shop.firm, 9940 + index * 4));
    store.bidMonths.push(bidsOf(shop.firm, 40 - index, [AREA], "2026-09"));
  });
  return store;
}

/** 보인 업체 값을 메모리 저장소의 장부에 되돌려 넣는다. 번호로 보인 값이 `번호를 주기 전에 본 값`으로 읽히면 안 된다. */
const ledgerInto = (store: MemoryTicketStore): BidDisplayLedger => ({
  record: async ({ entries }) => {
    for (const entry of entries) {
      if (entry.supplierPartyId === null || (entry.method !== "learned" && entry.method !== "segment-pick" && entry.method !== "market-pick")) continue;
      store.shown.push({
        auctionAttemptId: entry.auctionAttemptId, supplierPartyId: entry.supplierPartyId, method: entry.method,
        baseRelativeRate: entry.baseRelativeRates[0]!, entry,
      });
    }
  },
});

const NAMES = ["확장", "넣을 공고 보이는 쪽", "공고 상세", "넣을 공고 목록 칸", "넣을 공고 목록 값"];

describe("번호표의 값은 어느 화면에서 처음 읽어도 같다", () => {
  test("다섯 자리 가운데 무엇이 먼저 읽어도 사업장 열 곳의 금액이 같고 모두 다르며, 값을 보려면 공고를 열라는 칸이 나오지 않는다", async () => {
    let expected: ReturnType<typeof sorted> | null = null;
    for (const first of NAMES) {
      const store = newStore();
      const shown: Record<string, () => Promise<Shown>> = surfaces(ticketAccountValues(store), ledgerInto(store));
      for (const name of [first, ...NAMES.filter((entry) => entry !== first)]) {
        const amounts = sorted(await shown[name]!());
        expected ??= amounts;
        expect([first, name, amounts]).toEqual([first, name, expected]);
      }
      // 확장이 한 곳만 물어도 묶음 전원의 번호를 한 번에 저장한다.
      expect([store.tickets.length, store.calls.append]).toEqual([10, 1]);
    }
    expect(new Set(expected!.map(([, amount]) => amount)).size).toBe(10);
    expect(expected!.every(([, amount]) => /^\d+\.00$/u.test(amount))).toBe(true);
  });

  test("값이 있는지만 묻는 홈이 먼저 읽어도 번호와 값은 그대로고, 보이지 않은 값은 장부에 남지 않는다", async () => {
    const store = newStore();
    const expected = sorted(await surfaces(ticketAccountValues(newStore()))["확장"]!());
    const states = await surfaces(ticketAccountValues(store), ledgerInto(store), "states")["넣을 공고 보이는 쪽"]!();
    expect([sorted(states), store.shown]).toEqual([expected, []]);
    expect(sorted(await surfaces(ticketAccountValues(store), ledgerInto(store))["공고 상세"]!())).toEqual(expected);
    expect([store.tickets.length, store.calls.append]).toEqual([10, 1]);
  });

  test("사업장이 하나인 계정도 번호를 받으므로, 배정하지 않은 값을 내던 옛 학습 칸을 끈다", async () => {
    const store = newStore();
    const record = await runWith(
      board({ auctions: [notice], businesses: [linked(101n)], learnedValues, businessAreas: areas.slice(0, 1), accountValues: ticketAccountValues(store) }),
      { learnedPick: true },
    );
    if (record.state !== "confirmed") throw new Error("목록이 있어야 한다");
    expect([record.learned?.kind, record.rows[0]!.learnedPick]).toEqual(["off", null]);
  });
});
