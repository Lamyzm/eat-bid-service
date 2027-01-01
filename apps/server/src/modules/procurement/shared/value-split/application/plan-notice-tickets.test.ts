import { describe, expect, test } from "bun:test";
import { Temporal } from "@eatbid/domain";

import {
  AREA, AREA_CODE, bidsOf, listOf, OTHER_AREA, POSTED_AT, profileOf, seatAccountOf, shopOf, shownValueOf, ticketRow, type TicketShop,
} from "../../../../../../fixtures/ticket-values.fixture";
import type { FirmBidMonth } from "../domain/ticket-notice-fit";
import { planNoticeTickets, type NoticePlan } from "./plan-notice-tickets";
import { membersOf } from "./ticket-group";
import type { SeatAccount, ShownValue, StoredTicket, TicketList } from "./ticket-store";

const [GANA, NARAE, DAON] = [1, 2, 3].map((order) => shopOf(order)) as [TicketShop, TicketShop, TicketShop];
/** 다른 고객의 사업장이다. */
const HAEDEUL = shopOf(4, { workspaceId: 7n });
const FEW: TicketList = { kind: "none" };
const WAITING: TicketList = { kind: "waiting" };
const PENDING: TicketList = { kind: "pending" };
const K2 = (shop: TicketShop, cell = 9940) => listOf(shop.firm!, cell);

/** 공고 하나의 번호를 계획한다. 적지 않은 것은 `자리에 든 사업장마다 10월에 이 지역 공고 스무 건을 넣었고, 모두가 값을 묻는다`이다. */
function planOf(input: {
  /** 이 공고가 자리에 열린 사업장이다. */
  readonly shops: readonly TicketShop[];
  readonly lists: readonly TicketList[];
  readonly bids?: readonly FirmBidMonth[];
  readonly asked?: readonly TicketShop[];
  readonly accounts?: readonly SeatAccount[];
  readonly tickets?: readonly StoredTicket[];
  readonly shown?: readonly ShownValue[];
  readonly baseAmount?: string;
  readonly closed?: boolean;
  readonly rule?: "missing";
}): NoticePlan {
  const { shops } = input;
  const row = ticketRow(1n, input.baseAmount);
  const bids = input.bids ?? shops.map((shop) => bidsOf(shop.firm!, 20));
  const accounts = input.accounts ?? [...new Set(shops.map((shop) => shop.workspaceId ?? 4n))].map((workspaceId) => seatAccountOf(workspaceId));
  return planNoticeTickets({
    members: membersOf(accounts, shops.map((shop) => profileOf([shop]))),
    target: {
      auctionAttemptId: 1n, baseAmount: row.auction.baseAmount!, floorRate: row.auction.floorRate!, rule: input.rule === "missing" ? null : row.rule, inSeat: true,
    },
    notice: { postedAt: POSTED_AT, areaIds: [AREA], areaCodes: [AREA_CODE], itemIds: [] },
    state: { tickets: input.tickets ?? [], shown: input.shown ?? [] },
    asked: new Set((input.asked ?? shops).map((shop) => shop.number)),
    closed: input.closed ?? false,
    facts: {
      lists: new Map([[1n, new Map(shops.map((shop, index) => [shop.firm!, input.lists[index]!]))]]),
      bidMonths: new Map(shops.map((shop) => [shop.firm!, bids.filter((entry) => entry.supplierPartyId === shop.firm)])),
    },
  });
}

const givenOf = (plan: NoticePlan) => plan.added.map((ticket) => [ticket.businessNumber, ticket.cell, ticket.method]);
const numbersOf = (plan: NoticePlan) => plan.added.map((ticket) => ticket.businessNumber);
const stored = (plan: NoticePlan): readonly StoredTicket[] => plan.added.map((ticket, index) => ({ ...ticket, ticketId: BigInt(index + 1) }));

describe("K2가 없는 사업장", () => {
  test("석 달 기록이 모자란 사업장은 더 많이 넣었어도 K2가 있는 사업장 뒤에서 그 목록의 값을 받는다", () => {
    const plan = planOf({ shops: [GANA, NARAE], lists: [FEW, K2(NARAE)], bids: [bidsOf(GANA.firm!, 60), bidsOf(NARAE.firm!, 5)] });
    expect(givenOf(plan)).toEqual([[NARAE.number, 9940, "learned"], [GANA.number, 9955, "learned"]]);
    expect(plan.added[1]).toMatchObject({ reason: "next", basisSupplierPartyId: NARAE.firm, orderingBidCount: 60 });
  });

  test("다른 고객의 사업장에만 K2가 있어도 그 목록에서 받는다", () => {
    const plan = planOf({ shops: [GANA, HAEDEUL], lists: [FEW, K2(HAEDEUL)], asked: [GANA] });
    expect(givenOf(plan)).toEqual([[HAEDEUL.number, 9940, "learned"], [GANA.number, 9955, "learned"]]);
  });

  test("누구에게도 K2가 없으면 전국 규칙의 순위를 차례로 받고, 규칙도 서지 않으면 번호를 주지 않는다", () => {
    const plan = planOf({ shops: [GANA, NARAE], lists: [FEW, FEW], bids: [bidsOf(GANA.firm!, 60), bidsOf(NARAE.firm!, 5)] });
    const rule = ticketRow(1n).rule;
    const ranks = rule?.state === "applicable" ? rule.positions.map((position) => position.amount.amount) : [];
    expect(plan.added.map((ticket) => [ticket.businessNumber, ticket.amount.amount])).toEqual([[GANA.number, ranks[0]!], [NARAE.number, ranks[1]!]]);
    expect(plan.added[0]).toMatchObject({ method: "national-rule", basisSupplierPartyId: null, basisObservedThrough: null });
    const without = planOf({ shops: [GANA], lists: [FEW], rule: "missing" });
    expect([without.added, [...without.unnumbered.values()]]).toEqual([[], ["no-rule-value"]]);
  });
});

describe("K2를 계산하는 중인 공고", () => {
  test("이 공고의 목록이 아직 없으면 같은 계정의 사업장은 모두 기다린다", () => {
    for (const list of [PENDING, listOf(NARAE.firm!, 9940, { cells: null })]) {
      const plan = planOf({ shops: [GANA, NARAE], lists: [K2(GANA), list] });
      expect([plan.added, [...plan.unnumbered.values()]]).toEqual([[], ["calculating", "calculating"]]);
    }
  });

  test("한 고객이 계산을 기다려도 다른 고객은 번호를 받고, 기다린 고객은 계산이 끝난 뒤 다음 번호를 받는다", () => {
    const first = planOf({ shops: [GANA, NARAE, HAEDEUL], lists: [K2(GANA), PENDING, K2(HAEDEUL, 9900)] });
    expect(givenOf(first)).toEqual([[HAEDEUL.number, 9900, "learned"]]);
    expect(first.unnumbered).toEqual(new Map([[GANA.number, "calculating"], [NARAE.number, "calculating"]]));
    const later = planOf({ shops: [GANA, NARAE, HAEDEUL], lists: [K2(GANA), K2(NARAE), K2(HAEDEUL, 9900)], tickets: stored(first) });
    expect(later.tickets.get(HAEDEUL.number)).toMatchObject({ sequence: 1, cell: 9900 });
    expect(later.added.map((ticket) => [ticket.sequence, ticket.cell, ticket.basisSupplierPartyId])).toEqual([[2, 9915, HAEDEUL.firm], [3, 9930, HAEDEUL.firm]]);
  });

  test("첫 번호가 쓴 목록을 다시 계산하는 중이면 그 목록을 낸 계정만 기다린다", () => {
    const first = stored(planOf({ shops: [HAEDEUL], lists: [K2(HAEDEUL, 9900)] }));
    const neighbour = shopOf(5, { workspaceId: 7n });
    const plan = planOf({ shops: [GANA, HAEDEUL, neighbour], lists: [K2(GANA), PENDING, K2(neighbour)], tickets: first });
    expect(givenOf(plan)).toEqual([[GANA.number, 9940, "learned"]]);
    expect(plan.unnumbered).toEqual(new Map([[neighbour.number, "calculating"]]));
  });

  test("막 등록해 한 번도 계산하지 않은 사업장만 기다리고, 형제는 번호를 받으며 계산이 끝나면 다음 번호를 받는다", () => {
    const first = planOf({ shops: [GANA, NARAE, DAON], lists: [K2(GANA), WAITING, FEW], bids: [bidsOf(GANA.firm!, 60), bidsOf(DAON.firm!, 5)] });
    expect(numbersOf(first)).toEqual([GANA.number, DAON.number]);
    expect(first.unnumbered).toEqual(new Map([[NARAE.number, "calculating"]]));
    const later = planOf({ shops: [GANA, NARAE, DAON], lists: [K2(GANA), K2(NARAE, 9800), FEW], tickets: stored(first) });
    expect(later.added).toMatchObject([{ businessNumber: NARAE.number, sequence: 3, cell: 9970, reason: "next", basisSupplierPartyId: GANA.firm }]);
  });

  test("곧 K2가 생길 사업장이 있는 계정에만 전국 규칙을 굳히지 않는다", () => {
    const alone = planOf({ shops: [GANA, NARAE], lists: [FEW, WAITING] });
    expect([alone.added, [...alone.unnumbered.values()]]).toEqual([[], ["calculating", "calculating"]]);
    const shared = planOf({ shops: [GANA, NARAE, HAEDEUL], lists: [FEW, WAITING, FEW] });
    expect(shared.added).toMatchObject([{ businessNumber: HAEDEUL.number, method: "national-rule" }]);
  });
});

describe("차례와 이미 나간 번호", () => {
  test("다른 지역에만 넣던 사업장도 자리가 있으면 번호를 받는다. 투찰로 지역을 추측하지 않고 차례만 뒤로 간다", () => {
    const plan = planOf({ shops: [GANA, NARAE], lists: [K2(GANA), K2(NARAE)], bids: [bidsOf(GANA.firm!, 20), bidsOf(NARAE.firm!, 90, [OTHER_AREA])] });
    expect(plan.added).toMatchObject([
      { businessNumber: GANA.number, sequence: 1, orderingBidCount: 20 }, { businessNumber: NARAE.number, sequence: 2, orderingBidCount: 0 },
    ]);
  });

  test("누가 물었는지는 보지 않는다. 어느 고객이 먼저 열어도 모두의 번호가 같다", () => {
    const shops = [GANA, NARAE, HAEDEUL];
    const lists = [K2(GANA), K2(NARAE, 9900), K2(HAEDEUL, 9820)];
    const whole = givenOf(planOf({ shops, lists }));
    expect(whole).toHaveLength(3);
    for (const asked of [[GANA], [NARAE], [HAEDEUL]]) expect(givenOf(planOf({ shops, lists, asked }))).toEqual(whole);
  });

  test("새 고객이 들어와도 나간 번호는 그대로이고, 많이 넣었어도 다음 번호를 받는다", () => {
    const before = stored(planOf({ shops: [GANA, NARAE], lists: [K2(GANA), K2(NARAE)] }));
    const plan = planOf({
      shops: [GANA, NARAE, HAEDEUL], lists: [K2(GANA), K2(NARAE), K2(HAEDEUL)], tickets: before, bids: [bidsOf(HAEDEUL.firm!, 900)],
    });
    for (const ticket of before) expect(plan.tickets.get(ticket.businessNumber)).toEqual(ticket);
    expect(plan.added).toMatchObject([{ businessNumber: HAEDEUL.number, workspaceId: 7n, sequence: 3, cell: 9970 }]);
  });

  test("자리에서 빠진 사업장이 받은 배수는 다시 나가지 않는다", () => {
    const both = stored(planOf({ shops: [GANA, NARAE], lists: [K2(GANA), K2(NARAE)], bids: [bidsOf(GANA.firm!, 60), bidsOf(NARAE.firm!, 5)] }));
    const plan = planOf({ shops: [GANA, DAON], lists: [K2(GANA), K2(DAON)], tickets: both });
    expect(plan.added).toMatchObject([{ businessNumber: DAON.number, sequence: 3, cell: 9970 }]);
  });

  test("공고가 올라온 뒤에 이용권을 얻은 고객은 많이 넣었어도 뒤 번호를 받는다", () => {
    const late = seatAccountOf(7n, { passes: [{ startsAt: POSTED_AT.add({ hours: 1 }), endsAt: Temporal.Instant.from("2027-06-01T00:00:00Z") }] });
    const plan = planOf({
      shops: [GANA, HAEDEUL], lists: [K2(GANA), K2(HAEDEUL)], bids: [bidsOf(GANA.firm!, 5), bidsOf(HAEDEUL.firm!, 90)], accounts: [seatAccountOf(4n), late],
    });
    expect(numbersOf(plan)).toEqual([GANA.number, HAEDEUL.number]);
  });

  test("공고가 정정되면 차례와 배수를 지키고 금액만 다시 만든다", () => {
    const before = stored(planOf({ shops: [GANA, HAEDEUL], lists: [K2(GANA), K2(HAEDEUL)], bids: [bidsOf(GANA.firm!, 60), bidsOf(HAEDEUL.firm!, 5)] }));
    const plan = planOf({ shops: [GANA, HAEDEUL], lists: [K2(GANA, 9820), K2(HAEDEUL, 9820)], tickets: before, baseAmount: "20000000" });
    expect(plan.added).toMatchObject([
      { businessNumber: GANA.number, workspaceId: 4n, sequence: 1, cell: 9940, reason: "carried", amount: { amount: "17892000.00" } },
      { businessNumber: HAEDEUL.number, workspaceId: 7n, sequence: 2, cell: 9955, reason: "carried", amount: { amount: "17919000.00" } },
    ]);
  });

  test("번호를 주기 전에 값을 본 사업장만 본 값을 지키고, 나머지는 그 값을 비켜 번호를 받는다", () => {
    // 첫 사업장은 0.9940배를 이미 봤다. 다른 고객의 K2 첫 칸과 같다.
    const plan = planOf({ shops: [GANA, NARAE, HAEDEUL], lists: [K2(GANA), FEW, K2(HAEDEUL)], shown: [shownValueOf(1n, GANA.firm!, "89.4600")] });
    expect([...plan.shown.keys()]).toEqual([GANA.number]);
    expect(givenOf(plan)).toEqual([[HAEDEUL.number, 9955, "learned"], [NARAE.number, 9970, "learned"]]);
  });

  test("한 사업장이 본 값이 둘이면 마지막 값만 지키고, 앞에 본 값도 다른 고객에게 주지 않는다", () => {
    // 나중에 본 값이 앞에 온다. 0.9955배를 마지막에 봤고 그 전에 0.9940배를 봤다.
    const shown = [shownValueOf(1n, GANA.firm!, "89.5950"), shownValueOf(1n, GANA.firm!, "89.4600")];
    const plan = planOf({ shops: [GANA, NARAE, HAEDEUL], lists: [K2(GANA), FEW, K2(HAEDEUL)], shown });
    expect([...plan.shown]).toEqual([[GANA.number, shown[0]!]]);
    expect(givenOf(plan)).toEqual([[HAEDEUL.number, 9970, "learned"], [NARAE.number, 9985, "learned"]]);
  });

  test("이미 번호를 받은 사업장이 그 전에 본 값도 다른 고객에게 주지 않는다", () => {
    const tickets = stored(planOf({ shops: [GANA], lists: [K2(GANA)] }));
    const plan = planOf({ shops: [GANA, HAEDEUL], lists: [K2(GANA), K2(HAEDEUL)], tickets, shown: [shownValueOf(1n, GANA.firm!, "89.5950")] });
    expect([...plan.shown.keys()]).toEqual([]);
    expect(givenOf(plan)).toEqual([[HAEDEUL.number, 9970, "learned"]]);
  });

  test("두 고객이 이미 같은 값을 봤어도 그대로 둔다", () => {
    const shown = [shownValueOf(1n, GANA.firm!, "89.4600"), shownValueOf(1n, HAEDEUL.firm!, "89.4600")];
    const plan = planOf({ shops: [GANA, HAEDEUL], lists: [K2(GANA), K2(HAEDEUL)], shown });
    expect([plan.added, [...plan.shown.values()]]).toEqual([[], shown]);
  });

  test("마감 뒤에는 번호를 새로 주지 않는다", () => {
    const plan = planOf({ shops: [GANA, NARAE], lists: [K2(GANA), K2(NARAE)], closed: true });
    expect([plan.added, [...plan.unnumbered.values()]]).toEqual([[], ["own", "own"]]);
  });
});

describe("목록의 스무 칸을 다 쓴 공고", () => {
  /** 계정마다 사업장이 둘이고 가게마다 자기 K2가 있다. */
  const shops = Array.from({ length: 34 }, (_, index) => shopOf(index + 1, { workspaceId: BigInt(100 + Math.floor(index / 2)) }));
  const lists = shops.map((shop) => K2(shop, 9900));

  test("스물한 번째 사업장부터 나간 값 사이의 빈 곳에서 받고, 금액은 모두 다르다", () => {
    const plan = planOf({ shops, lists });
    expect(plan.added.map((ticket) => ticket.sequence)).toEqual(shops.map((_, index) => index + 1));
    expect(new Set(plan.added.map((ticket) => ticket.amount.amount)).size).toBe(shops.length);
    const listed = new Set(lists.flatMap((list) => list.kind === "ready" ? list.cells ?? [] : []));
    expect(plan.added.map((ticket) => listed.has(ticket.cell))).toEqual(shops.map((_, index) => index < 20));
    expect(plan.added.every((ticket) => ticket.cell >= 9800 && ticket.cell <= 10200)).toBe(true);
    expect(plan.unnumbered.size).toBe(0);
  });

  test("겹치지 않는 금액이 더 없으면 앞 사업장의 번호는 그대로 두고 나머지에만 값을 주지 않는다", () => {
    // 기초금액이 작아 원 단위로 올리면 서로 다른 금액이 몇 개 나오지 않는다.
    const plan = planOf({ shops, lists, baseAmount: "500" });
    expect(new Set(plan.added.map((ticket) => ticket.amount.amount)).size).toBe(plan.added.length);
    expect(plan.added.length + plan.unnumbered.size).toBe(shops.length);
    expect(new Set(plan.unnumbered.values())).toEqual(new Set(["no-room"]));
  });
});
