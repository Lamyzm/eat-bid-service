import { describe, expect, test } from "bun:test";

import {
  AREA, AREA_CODE, bidsOf, listOf, MemoryTicketStore, OTHER_AREA_CODE, POSTED_AT, profileOf, seatAccountOf, shopOf, shownValueOf, TICKET_NOW, ticketAccountValues, ticketInput, ticketRow, type TicketShop,
} from "../../../../../../fixtures/ticket-values.fixture";
import { valueReads } from "../../../../../../fixtures/value-reads.fixture";
import { businessValueLedgerEntries, type BusinessValueRecord } from "../../../application/decide-business-value";
import type { ValueReadFailure } from "../../value-reads/application/value-reads";
import type { DecideAccountValuesInput } from "./account-value-request";
import type { AccountValues } from "./account-values";

const TEN = Array.from({ length: 10 }, (_, index) => shopOf(index + 1));
const [GANA, NARAE, DAON] = TEN as [TicketShop, TicketShop, TicketShop];
const NOT_READ = { kind: "not-computed", readFailed: true } as const;

/** 사업장마다 K2와 이 지역 투찰이 있다. */
function storeOf(shops: readonly TicketShop[]): MemoryTicketStore {
  const store = new MemoryTicketStore(shops.map((shop) => profileOf([shop])));
  shops.forEach((shop, index) => {
    store.lists.set(shop.firm!, listOf(shop.firm!, 9940 + index * 4));
    store.bidMonths.push(bidsOf(shop.firm!, 40 - index));
  });
  return store;
}

const amountOf = (value: BusinessValueRecord) => value.kind === "value" ? value.position.amount.amount : value.kind;
const amountsOf = (values: AccountValues, input: DecideAccountValuesInput) =>
  input.rows.map((row) => input.valued.businesses.map((business) => amountOf(values.of(row.auction.auctionAttemptId, business.registeredBusinessId))));
const cellsOf = (store: MemoryTicketStore) => new Map(store.tickets.map((ticket) =>
  [`${ticket.auctionAttemptId}/${ticket.baseAmount.amount}/${ticket.businessNumber}`, `${ticket.sequence}:${ticket.cell}`]));

describe("번호를 정하고 저장하기", () => {
  test("읽는 순서와 사람과 화면을 섞어도 같은 번호가 나온다", async () => {
    const rows = Array.from({ length: 12 }, (_, index) => ticketRow(BigInt(index + 1), String(3_000_000 + index * 770_001)));
    const whole = storeOf(TEN);
    await ticketAccountValues(whole).decide(ticketInput(TEN, rows));

    // 확장이 사업장 하나로 먼저 열고, 사업장 셋만 고른 목록이 읽고, 상세가 뒤의 공고부터 거꾸로 읽는다.
    const mixed = storeOf(TEN);
    const gate = ticketAccountValues(mixed);
    await gate.decide(ticketInput(TEN, [rows[4]!], { purpose: { kind: "open", businessIds: [TEN[9]!.id] } }));
    await gate.decide(ticketInput([DAON, NARAE], rows.slice(3, 6)));
    for (const row of [...rows].reverse()) {
      await gate.decide(ticketInput(TEN, [row], { asOf: TICKET_NOW.add({ hours: 30 }), purpose: { kind: "open", businessIds: [GANA.id, DAON.id] } }));
    }
    expect(cellsOf(mixed)).toEqual(cellsOf(whole));
    expect(whole.tickets).toHaveLength(120);
  });

  test("처음 읽는 요청이 모두의 번호를 한 번에 저장하고, 다시 읽을 때는 저장한 값만 읽는다", async () => {
    const store = storeOf(TEN);
    const input = ticketInput(TEN, [ticketRow(1n), ticketRow(2n, "7654321")]);
    const first = await ticketAccountValues(store).decide(input);
    expect(store.calls).toEqual({ openings: 1, notices: 0, numbers: 1, state: 2, lists: 1, bidMonths: 1, lock: 1, append: 1 });
    for (const row of amountsOf(first, input)) expect(new Set(row).size).toBe(10);

    // 모형이 바뀌어 목록이 달라져도 이미 정한 값은 그대로다.
    for (const shop of TEN) store.lists.set(shop.firm!, listOf(shop.firm!, 9820));
    const again = await ticketAccountValues(store).decide(input);
    expect(amountsOf(again, input)).toEqual(amountsOf(first, input));
    expect(store.calls).toEqual({ openings: 2, notices: 0, numbers: 2, state: 3, lists: 1, bidMonths: 1, lock: 1, append: 1 });
  });

  test("첫 사업장은 자기 K2를 받고 다음 사업장은 첫 사업장의 목록에서 받는다", async () => {
    const store = storeOf([GANA, NARAE]);
    // 예시푸드가 두 배 넘게 넣어 늘 먼저다.
    store.bidMonths.push(bidsOf(GANA.firm!, 500));
    await ticketAccountValues(store).decide(ticketInput([NARAE, GANA], [ticketRow(1n)]));
    expect(store.tickets).toMatchObject([
      { businessNumber: GANA.number, sequence: 1, cell: 9940, reason: "own", methodVersion: "0123456789ab", basisSupplierPartyId: GANA.firm, orderingBidCount: 540 },
      { businessNumber: NARAE.number, sequence: 2, cell: 9955, reason: "next", methodVersion: "0123456789ab+split-3", basisSupplierPartyId: GANA.firm, orderingBidCount: 39 },
    ]);
  });

  test("화면 장부에는 받은 값과, 그 목록을 실제로 계산한 build의 시각이 남는다", async () => {
    const store = storeOf([GANA]);
    const row = ticketRow(1n);
    const value = (await ticketAccountValues(store).decide(ticketInput([GANA], [row]))).of(1n, GANA.id);
    const [entry, ...others] = businessValueLedgerEntries(row.auction, row.rule, [value]);
    expect([entry, others]).toMatchObject([{ supplierPartyId: GANA.firm, method: "learned", methodVersion: "0123456789ab", baseRelativeRates: ["89.4600"] }, []]);
    expect(entry!.basisObservedThrough?.toString()).toBe("2026-12-04T04:10:00Z");
  });

  test("잠그기 전에 다른 요청이 저장했으면 그 번호를 그대로 보이고 다시 저장하지 않는다", async () => {
    const store = storeOf(TEN);
    const other: ReturnType<typeof amountsOf> = [];
    const input = ticketInput(TEN, [ticketRow(1n)]);
    store.beforeLock = async () => { other.push(...amountsOf(await ticketAccountValues(store).decide(input), input)); };
    const values = await ticketAccountValues(store).decide(input);
    expect(amountsOf(values, input)).toEqual(other);
    expect(store.calls.append).toBe(1);
  });

  test("나중에 등록한 사업장은 다음 번호를 받고 앞 번호는 그대로다", async () => {
    const store = storeOf([GANA, NARAE]);
    const row = ticketRow(1n);
    await ticketAccountValues(store).decide(ticketInput([GANA, NARAE], [row]));
    const before = [...store.tickets];
    const late = shopOf(3, { registeredAt: "2026-12-05T12:00:00Z" });
    store.profiles = [...store.profiles, profileOf([late])];
    store.lists.set(late.firm!, listOf(late.firm!, 9900));
    store.bidMonths.push(bidsOf(late.firm!, 900));
    await ticketAccountValues(store).decide(ticketInput([late], [row]));
    expect(store.tickets.slice(0, 2)).toEqual(before);
    expect(store.tickets[2]).toMatchObject({ businessNumber: late.number, sequence: 3, reason: "next", basisSupplierPartyId: before[0]!.basisSupplierPartyId });
  });

  test("첫 사업장을 계정에서 뺀 뒤에 등록한 사업장도 그 사업장의 목록에서 이어 받는다", async () => {
    const store = storeOf([GANA, NARAE, DAON]);
    store.profiles = [GANA, NARAE].map((shop) => profileOf([shop]));
    const row = ticketRow(1n);
    await ticketAccountValues(store).decide(ticketInput([GANA, NARAE], [row]));
    // 이 공고의 첫 차례는 예시축산이다. 그 사업장을 뺀 뒤에 보기유통을 등록한다.
    store.profiles = [GANA, DAON].map((shop) => profileOf([shop]));
    await ticketAccountValues(store).decide(ticketInput([GANA, DAON], [row]));
    expect(store.tickets.map((ticket) => [ticket.businessNumber, ticket.sequence, ticket.cell, ticket.basisSupplierPartyId])).toEqual([
      [NARAE.number, 1, 9944, NARAE.firm], [GANA.number, 2, 9959, NARAE.firm], [DAON.number, 3, 9974, NARAE.firm],
    ]);
  });

  test("기초금액이 정정되면 배수와 차례는 그대로이고 금액만 다시 만든다", async () => {
    const store = storeOf([GANA, NARAE, DAON]);
    const gate = ticketAccountValues(store);
    await gate.decide(ticketInput([GANA, NARAE, DAON], [ticketRow(1n)]));
    for (const shop of [GANA, NARAE, DAON]) store.lists.set(shop.firm!, listOf(shop.firm!, 9820));
    await gate.decide(ticketInput([DAON], [ticketRow(1n, "12500000")]));
    const [before, after] = [store.tickets.slice(0, 3), store.tickets.slice(3)];
    const slotOf = (tickets: typeof before) => tickets.map(({ businessNumber, sequence, cell }) => ({ businessNumber, sequence, cell }));
    expect(slotOf(after)).toEqual(slotOf(before));
    expect(after.every((ticket) => ticket.reason === "carried")).toBe(true);
    expect(after[0]!.amount.amount).not.toBe(before[0]!.amount.amount);
  });
});

describe("저장하지 못했을 때와 번호를 주지 않는 공고", () => {
  test("저장에 실패하면 값을 내지 않고 읽지 못함으로 내며, 이미 저장한 공고의 값은 그대로 보인다", async () => {
    const store = storeOf([GANA, NARAE]);
    const input = ticketInput([GANA, NARAE], [ticketRow(1n), ticketRow(2n)]);
    const saved = await ticketAccountValues(store).decide({ ...input, rows: [input.rows[0]!] });
    store.failing = { append: true };
    const failures: ValueReadFailure[] = [];
    const values = await ticketAccountValues(store, valueReads({ failures })).decide(input);
    expect(values.of(1n, GANA.id)).toEqual(saved.of(1n, GANA.id));
    expect([values.of(2n, GANA.id), values.of(2n, NARAE.id)]).toEqual([NOT_READ, NOT_READ]);
    expect(failures).toMatchObject([{ source: "split", outcome: "failed" }]);
    expect(store.tickets).toHaveLength(2);
  });

  test("K2 목록이나 번호를 읽지 못하면 값 없음이 아니라 읽지 못함이다", async () => {
    for (const call of ["openings", "numbers", "state", "lists", "bidMonths"] as const) {
      const store = storeOf([GANA]);
      store.failing = { [call]: true };
      expect((await ticketAccountValues(store).decide(ticketInput([GANA], [ticketRow(1n)]))).of(1n, GANA.id)).toEqual(NOT_READ);
      expect(store.tickets).toEqual([]);
    }
  });

  test("하한 88% 공고, 기초금액이 없는 공고, 이용권이 없는 계정, 자리 밖 공고는 저장소를 부르지 않는다", async () => {
    const store = storeOf([GANA]);
    const row = ticketRow(2n);
    const values = await ticketAccountValues(store).decide(ticketInput([GANA], [
      ticketRow(1n, "10000000", "88.000"), { ...row, auction: { ...row.auction, baseAmount: null } },
      { ...ticketRow(3n), access: { kind: "withheld", reason: "no-seat" } }, { ...ticketRow(4n), access: { kind: "withheld", reason: "out-of-seat" } },
    ]));
    expect([1n, 2n, 3n, 4n].map((id) => values.of(id, GANA.id).kind)).toEqual(["not-offered", "not-computed", "no-pass", "not-offered"]);
    expect(Object.values(store.calls).every((count) => count === 0)).toBe(true);
  });

  test("번호를 주기 전에 값을 본 사업장은 화면 장부의 값을 그대로 보고, 보지 않은 형제는 그 값을 비켜 번호를 받는다", async () => {
    const store = storeOf([GANA, NARAE]);
    store.shown.push(shownValueOf(1n, GANA.firm!, "89.4960"));
    const row = ticketRow(1n);
    const values = await ticketAccountValues(store).decide(ticketInput([GANA, NARAE], [row]));
    const shown = values.of(1n, GANA.id);
    expect(shown).toMatchObject({ kind: "value", method: "segment-pick", position: { amount: { amount: "8949600.00" }, baseRelativeRate: "89.4960" } });
    // 다시 보인 값도 처음과 같은 장부 줄이다. 줄이 달라지면 마지막에 보인 값이 바뀐다.
    expect(businessValueLedgerEntries(row.auction, row.rule, [shown])).toEqual([store.shown[0]!.entry]);
    // 예시축산의 K2는 예시푸드가 이미 본 0.9944배다.
    expect(store.tickets).toMatchObject([{ businessNumber: NARAE.number, sequence: 1, cell: 9959, reason: "next" }]);
    expect(values.of(1n, NARAE.id)).toMatchObject({ kind: "value", method: "learned", position: { baseRelativeRate: "89.6310" }, source: { kind: "assigned" } });
    // 기초금액이 정정돼도 본 %를 지킨다.
    const corrected = await ticketAccountValues(store).decide(ticketInput([GANA, NARAE], [ticketRow(1n, "20000000")]));
    expect(corrected.of(1n, GANA.id)).toMatchObject({ position: { amount: { amount: "17899200.00" }, baseRelativeRate: "89.4960" } });
  });

  test("마감 뒤에 물으면 저장하지 않고, 받은 번호가 있으면 그 값, 없으면 그 업체의 K2를 낸다", async () => {
    const store = storeOf([GANA, NARAE]);
    await ticketAccountValues(store).decide(ticketInput([GANA, NARAE], [ticketRow(1n)]));
    const values = await ticketAccountValues(store).decide(ticketInput([GANA, NARAE], [ticketRow(1n), ticketRow(2n)], { purpose: { kind: "closed", opened: true } }));
    expect(values.of(1n, NARAE.id)).toMatchObject({ source: { kind: "assigned" } });
    expect(values.of(2n, NARAE.id)).toMatchObject({ position: { baseRelativeRate: "89.4960" }, source: { kind: "unassigned" } });
    expect(store.calls.append).toBe(1);
    // 마감 때 이용권이 없던 계정도 원래 받을 값은 안다.
    store.profiles = [];
    expect((await ticketAccountValues(store).decide(ticketInput([NARAE], [ticketRow(2n)], { purpose: { kind: "closed", opened: true } }))).of(2n, NARAE.id))
      .toMatchObject({ position: { baseRelativeRate: "89.4960" } });
  });

  test("마감 전에 번호를 본 적이 없는 계정에는 다른 고객이 열어 정해진 번호와 본 값을 쓰지 않는다. 번호가 없는 공고와 답이 같다(#1594)", async () => {
    const store = storeOf([GANA, NARAE, shopOf(4, { workspaceId: 5n })]);
    await ticketAccountValues(store).decide(ticketInput([shopOf(4, { workspaceId: 5n })], [ticketRow(1n)]));
    expect(store.tickets).toHaveLength(3);
    // 예시축산을 함께 등록한 다른 고객이 번호를 주기 전에 본 값이다.
    store.shown.push(shownValueOf(3n, NARAE.firm!, "89.0100"));
    const rows = [1n, 2n, 3n].map((id) => ticketRow(id));
    const values = await ticketAccountValues(store).decide(ticketInput([GANA, NARAE], rows, { purpose: { kind: "closed", opened: false } }));
    for (const [shop, rate] of [[GANA, "89.4600"], [NARAE, "89.4960"]] as const) {
      for (const id of [1n, 2n, 3n]) expect(values.of(id, shop.id)).toMatchObject({ method: "learned", position: { baseRelativeRate: rate }, source: { kind: "unassigned" } });
    }
    // 번호를 본 계정이라면 정해진 번호의 값이다.
    const opened = await ticketAccountValues(store).decide(ticketInput([GANA, NARAE], rows, { purpose: { kind: "closed", opened: true } }));
    expect(opened.of(1n, NARAE.id)).toMatchObject({ source: { kind: "assigned" } });
    expect(amountOf(opened.of(1n, NARAE.id))).not.toBe(amountOf(values.of(1n, NARAE.id)));
  });
});

describe("같은 공고를 보는 다른 고객", () => {
  /** 계정 5와 6의 사업장이다. */
  const [HAEDEUL, BOGI] = [shopOf(4, { workspaceId: 5n }), shopOf(5, { workspaceId: 6n })] as const;

  test("계정이 달라도 서로 다른 금액을 받고, 누가 먼저 열어도 같은 번호다", async () => {
    const shops = [GANA, NARAE, HAEDEUL, BOGI];
    const expected = storeOf(shops);
    await ticketAccountValues(expected).decide(ticketInput([GANA, NARAE], [ticketRow(1n)]));
    expect(new Set(expected.tickets.map((ticket) => ticket.amount.amount)).size).toBe(4);
    for (const first of [[HAEDEUL], [BOGI]]) {
      const store = storeOf(shops);
      await ticketAccountValues(store).decide(ticketInput(first, [ticketRow(1n)]));
      expect(cellsOf(store)).toEqual(cellsOf(expected));
    }
  });

  test("두 계정에 등록된 번호는 어느 계정에서 봐도 같은 금액이고, 번호는 한 장이다", async () => {
    const store = storeOf([GANA, HAEDEUL]);
    const again = { ...GANA, id: 91n, workspaceId: 5n, registeredAt: "2026-11-01T00:00:00Z" };
    store.profiles = [profileOf([GANA, again]), profileOf([HAEDEUL])];
    const row = ticketRow(1n);
    const mine = await ticketAccountValues(store).decide(ticketInput([GANA], [row]));
    const theirs = await ticketAccountValues(store).decide(ticketInput([again, HAEDEUL], [row]));
    expect(theirs.of(1n, again.id)).toEqual(mine.of(1n, GANA.id));
    expect(new Map(store.tickets.map((ticket) => [ticket.businessNumber, ticket.workspaceId]))).toEqual(new Map([[GANA.number, 4n], [HAEDEUL.number, 5n]]));
    expect(store.tickets).toHaveLength(2);
  });

  test("새 고객이 등록해도 이미 받은 값은 그대로다", async () => {
    const store = storeOf([GANA, NARAE, HAEDEUL]);
    store.profiles = [GANA, NARAE].map((shop) => profileOf([shop]));
    const input = ticketInput([GANA, NARAE], [ticketRow(1n)]);
    const before = await ticketAccountValues(store).decide(input);
    store.profiles = [...store.profiles, profileOf([HAEDEUL])];
    store.bidMonths.push(bidsOf(HAEDEUL.firm!, 900));
    const theirs = await ticketAccountValues(store).decide(ticketInput([HAEDEUL], [ticketRow(1n)]));
    expect(amountsOf(await ticketAccountValues(store).decide(input), input)).toEqual(amountsOf(before, input));
    expect(amountsOf(before, input).flat()).not.toContain(amountOf(theirs.of(1n, HAEDEUL.id)));
  });

  test("한 고객의 K2가 아직 없어도 다른 고객의 값은 나온다", async () => {
    const store = storeOf([GANA, NARAE, HAEDEUL]);
    store.lists.set(NARAE.firm!, { kind: "pending" });
    const waiting = await ticketAccountValues(store).decide(ticketInput([GANA, NARAE], [ticketRow(1n)]));
    expect([GANA, NARAE].map((shop) => waiting.of(1n, shop.id).kind)).toEqual(["not-computed", "not-computed"]);
    const values = await ticketAccountValues(store).decide(ticketInput([HAEDEUL], [ticketRow(1n)]));
    expect(values.of(1n, HAEDEUL.id).kind).toBe("value");
  });

  test("이 공고의 번호를 받지 않는 고객이 번호를 주기 전에 본 금액도 다른 사업장에 주지 않는다", async () => {
    const store = storeOf([GANA, HAEDEUL]);
    store.seatAccounts = [seatAccountOf(4n), seatAccountOf(5n, { areaCodes: [OTHER_AREA_CODE] })];
    // 예시푸드의 K2는 0.9940배(89.46%)다.
    store.shown.push(shownValueOf(1n, HAEDEUL.firm!, "89.4600"));
    await ticketAccountValues(store).decide(ticketInput([GANA], [ticketRow(1n)]));
    expect(store.tickets).toMatchObject([{ businessNumber: GANA.number, sequence: 1, cell: 9955, reason: "next" }]);
  });

  test("자리 지역이 다른 고객의 사업장은 이 공고의 번호를 받지 않고, 두 지역에 열린 공고에서는 함께 나눠 받는다", async () => {
    const store = storeOf([GANA, HAEDEUL]);
    store.seatAccounts = [seatAccountOf(4n), seatAccountOf(5n, { areaCodes: [OTHER_AREA_CODE] })];
    store.notices.set(2n, { postedAt: POSTED_AT, areaIds: [AREA], areaCodes: [AREA_CODE, OTHER_AREA_CODE], itemIds: [] });
    await ticketAccountValues(store).decide(ticketInput([GANA], [ticketRow(1n), ticketRow(2n)]));
    expect(store.tickets.map((ticket) => [ticket.auctionAttemptId, ticket.businessNumber])).toEqual([[1n, GANA.number], [2n, GANA.number], [2n, HAEDEUL.number]]);
  });

  test("점검 계정이나 자리에서 막 빠진 계정이 물으면 계산 전으로 답하고 아무 번호도 정하지 않는다", async () => {
    const store = storeOf([GANA]);
    store.seatAccounts = [seatAccountOf(5n)];
    expect((await ticketAccountValues(store).decide(ticketInput([GANA], [ticketRow(1n)]))).of(1n, GANA.id)).toEqual({ kind: "not-computed" });
    expect([store.tickets, store.calls.append]).toEqual([[], 0]);
  });

  test("자리 밖 공고는 마감 뒤에도 번호를 찾지 않는다. 그때 본 값은 화면 장부를 읽는 쪽이 낸다(#1594)", async () => {
    const store = storeOf([GANA]);
    const closed = { kind: "closed", opened: true } as const;
    await ticketAccountValues(store).decide(ticketInput([GANA], [ticketRow(1n)]));
    store.seatAccounts = [];
    const outside = [1n, 2n].map((id) => ({ ...ticketRow(id), access: { kind: "withheld", reason: "out-of-seat" } as const }));
    const values = await ticketAccountValues(store).decide(ticketInput([GANA], outside, { purpose: closed }));
    expect([1n, 2n].map((id) => values.of(id, GANA.id))).toEqual([{ kind: "not-offered" }, { kind: "not-offered" }]);
  });

  test("공고마다 밀린 다른 요청에 차례를 준다", async () => {
    const store = storeOf([GANA, HAEDEUL]);
    const readNotices = store.readOpenings.bind(store);
    // 공고 하나의 계획이 한 조각(8ms)보다 오래 걸리게 한다.
    store.readOpenings = async (transaction, query) => {
      const openings = await readNotices(transaction, query);
      return { ...openings, notices: new Map([...openings.notices].map(([id, notice]) => [id, Object.defineProperty({ ...notice }, "postedAt", {
        get: () => {
          const until = performance.now() + 10;
          while (performance.now() < until);
          return notice.postedAt;
        },
      })])) };
    };
    const rows = [1n, 2n, 3n, 4n, 5n].map((id) => ticketRow(id));
    let resolved = false;
    let turns = 0;
    const otherRequest = () => {
      if (resolved) return;
      turns += 1;
      setImmediate(otherRequest);
    };
    setImmediate(otherRequest);
    await ticketAccountValues(store).decide(ticketInput([GANA], rows));
    resolved = true;
    expect(turns).toBeGreaterThanOrEqual(rows.length - 1);
  });
});

describe("체험 계정(ADR 0159)", () => {
  /** 고객보다 먼저 등록했고 이 지역에 가장 많이 넣은 사업장이다. 고객이었다면 이 공고의 첫 번호를 받는다. */
  const TRIAL = shopOf(4, { workspaceId: 9n, registeredAt: "2026-09-01T00:00:00Z" });
  const customers = [GANA, NARAE];
  const row = ticketRow(1n);

  function withTrial(trial: TicketShop = TRIAL): MemoryTicketStore {
    const store = storeOf([...customers, trial]);
    store.bidMonths.push(bidsOf(trial.firm!, 900));
    store.trialAccount = seatAccountOf(9n, { trial: true });
    return store;
  }

  test("지금 들어온 새 고객이 받을 금액을 보고, 번호는 저장하지 않는다", async () => {
    const store = withTrial();
    const values = await ticketAccountValues(store).decide(ticketInput([TRIAL], [row]));
    expect(store.tickets).toEqual([]);
    expect([store.calls.lock, store.calls.append]).toEqual([0, 0]);

    // 같은 사업장이 물은 시각에 가입한 고객이었을 때 받는 번호다.
    const joined = storeOf([...customers, { ...TRIAL, registeredAt: TICKET_NOW.toString() }]);
    joined.bidMonths.push(bidsOf(TRIAL.firm!, 900));
    const asCustomer = await ticketAccountValues(joined).decide(ticketInput([TRIAL], [row]));
    expect(joined.tickets.at(-1)).toMatchObject({ businessNumber: TRIAL.number, sequence: 3 });
    expect(amountOf(values.of(1n, TRIAL.id))).toBe(amountOf(asCustomer.of(1n, TRIAL.id)));
  });

  test("체험 계정이 먼저 열어 본 공고에서도 고객은 체험 계정이 없을 때와 같은 번호를 받는다", async () => {
    const expected = storeOf(customers);
    await ticketAccountValues(expected).decide(ticketInput(customers, [row]));
    const store = withTrial();
    const gate = ticketAccountValues(store);
    const seen = await gate.decide(ticketInput([TRIAL], [row]));
    expect(seen.of(1n, TRIAL.id).kind).toBe("value");
    await gate.decide(ticketInput(customers, [row]));
    expect(store.tickets).toEqual(expected.tickets);
    // 고객의 번호가 정해진 뒤에도 체험 계정은 그 다음 번호의 금액을 본다.
    const again = await gate.decide(ticketInput([TRIAL], [row]));
    expect(amountOf(again.of(1n, TRIAL.id))).toBe(amountOf(seen.of(1n, TRIAL.id)));
    expect(store.tickets.map((ticket) => ticket.amount.amount)).not.toContain(amountOf(again.of(1n, TRIAL.id)));
    expect(store.tickets).toHaveLength(2);
  });

  test("고객이 등록한 사업자번호를 넣으면 그 고객과 같은 금액을 본다", async () => {
    const same = { ...GANA, id: 91n, workspaceId: 9n, registeredAt: "2026-09-01T00:00:00Z" };
    const store = withTrial();
    store.profiles = [profileOf([GANA, same]), profileOf([NARAE])];
    const seen = await ticketAccountValues(store).decide(ticketInput([same], [row]));
    const customer = await ticketAccountValues(store).decide(ticketInput(customers, [row]));
    expect(amountOf(seen.of(1n, same.id))).toBe(amountOf(customer.of(1n, GANA.id)));
    expect(store.tickets.every((ticket) => ticket.workspaceId === 4n)).toBe(true);
  });
});
