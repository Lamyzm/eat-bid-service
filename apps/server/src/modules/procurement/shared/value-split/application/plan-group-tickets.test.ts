import { describe, expect, test } from "bun:test";
import { Temporal } from "@eatbid/domain";

import {
  AREA, bidsOf, laterBidOf, listOf, OTHER_AREA, POSTED_AT, profileOf, shopOf, shownValueOf, ticketRow, type TicketShop,
} from "../../../../../../fixtures/ticket-values.fixture";
import type { FirmBidMonth } from "../domain/ticket-notice-fit";
import type { AccountValuePurpose } from "./account-value-request";
import { planGroupTickets, type GroupPlan } from "./plan-group-tickets";
import { ticketGroupsOf } from "./ticket-group";
import type { NumberProfile, ShownValue, StoredTicket, TicketList } from "./ticket-store";

const [GANA, NARAE, DAON] = [1, 2, 3].map((order) => shopOf(order)) as [TicketShop, TicketShop, TicketShop];
const FEW: TicketList = { kind: "too-few-records" };
const WAITING: TicketList = { kind: "waiting" };
const PENDING: TicketList = { kind: "pending" };
const K2 = (shop: TicketShop, cell = 9940) => listOf(shop.firm!, cell);

/** 공고 하나에서 묶음 하나를 계획한다. 적지 않은 것은 `10월에 이 지역 공고 스무 건을 넣은 사업장이 이 지역 공고의 목록을 읽는다`이다. */
function planOf(input: {
  readonly shops: readonly TicketShop[];
  readonly lists: readonly TicketList[];
  readonly bids?: readonly FirmBidMonth[];
  readonly asked?: readonly TicketShop[];
  readonly profiles?: readonly NumberProfile[];
  readonly tickets?: readonly StoredTicket[];
  readonly shown?: readonly ShownValue[];
  readonly baseAmount?: string;
  readonly purpose?: AccountValuePurpose["kind"];
  readonly rule?: "missing";
}): GroupPlan {
  const { shops } = input;
  const row = ticketRow(1n, input.baseAmount);
  const bids = input.bids ?? shops.map((shop) => bidsOf(shop.firm!, 20));
  const asked = (input.asked ?? shops).map((shop) => shop.number);
  return planGroupTickets({
    group: ticketGroupsOf(input.profiles ?? shops.map((shop) => profileOf([shop])), asked).byNumber.get(asked[0]!)!,
    target: { auctionAttemptId: 1n, baseAmount: row.auction.baseAmount!, floorRate: row.auction.floorRate!, rule: input.rule === "missing" ? null : row.rule },
    state: { tickets: input.tickets ?? [], shown: input.shown ?? [] },
    asked: new Set(asked),
    purpose: input.purpose ?? "list",
    facts: {
      lists: new Map([[1n, new Map(shops.map((shop, index) => [shop.firm!, input.lists[index]!]))]]),
      notices: new Map([[1n, { postedAt: POSTED_AT, areaIds: [AREA], itemIds: [] }]]),
      bidMonths: new Map(shops.map((shop) => [shop.firm!, bids.filter((entry) => entry.supplierPartyId === shop.firm)])),
    },
  });
}

const givenOf = (plan: GroupPlan) => plan.added.map((ticket) => [ticket.businessNumber, ticket.cell, ticket.method]);
const stored = (plan: GroupPlan): readonly StoredTicket[] => plan.added.map((ticket, index) => ({ ...ticket, ticketId: BigInt(index + 1) }));

describe("K2가 없는 사업장", () => {
  test("석 달 기록이 모자란 사업장은 더 많이 넣었어도 K2가 있는 사업장 뒤에서 그 목록의 값을 받는다", () => {
    const plan = planOf({ shops: [GANA, NARAE], lists: [FEW, K2(NARAE)], bids: [bidsOf(GANA.firm!, 60), bidsOf(NARAE.firm!, 5)] });
    expect(givenOf(plan)).toEqual([[NARAE.number, 9940, "learned"], [GANA.number, 9955, "learned"]]);
    expect(plan.added[1]).toMatchObject({ reason: "next", basisSupplierPartyId: NARAE.firm, orderingBidCount: 60 });
  });

  test("넣을 수 없는 지역의 형제에게만 K2가 있어도 그 목록에서 받고, 첫 칸도 자기 K2로 적지 않는다", () => {
    const plan = planOf({ shops: [GANA, NARAE], lists: [FEW, K2(NARAE)], bids: [bidsOf(GANA.firm!, 20), bidsOf(NARAE.firm!, 20, [OTHER_AREA])], asked: [GANA] });
    expect(plan.added).toMatchObject([{ businessNumber: GANA.number, cell: 9940, reason: "next", basisSupplierPartyId: NARAE.firm }]);
  });

  test("묶음의 누구에게도 K2가 없으면 전국 규칙의 순위를 차례로 받고, 규칙도 서지 않으면 번호를 주지 않는다", () => {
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
  test("이 공고의 목록이 아직 없으면 묶음의 누구에게도 번호를 주지 않는다", () => {
    for (const list of [PENDING, listOf(NARAE.firm!, 9940, { cells: null })]) {
      const plan = planOf({ shops: [GANA, NARAE], lists: [K2(GANA), list] });
      expect([plan.added, [...plan.unnumbered.values()]]).toEqual([[], ["calculating", "calculating"]]);
    }
  });

  test("막 등록해 한 번도 계산하지 않은 사업장만 기다리고, 형제는 번호를 받으며 계산이 끝나면 다음 번호를 받는다", () => {
    const first = planOf({ shops: [GANA, NARAE, DAON], lists: [K2(GANA), WAITING, FEW], bids: [bidsOf(GANA.firm!, 60), bidsOf(DAON.firm!, 5)] });
    expect(givenOf(first).map(([number]) => number)).toEqual([GANA.number, DAON.number]);
    expect(first.unnumbered).toEqual(new Map([[NARAE.number, "calculating"]]));
    const later = planOf({ shops: [GANA, NARAE, DAON], lists: [K2(GANA), K2(NARAE, 9800), FEW], tickets: stored(first) });
    expect(later.added).toMatchObject([{ businessNumber: NARAE.number, sequence: 3, cell: 9970, reason: "next", basisSupplierPartyId: GANA.firm }]);
  });

  test("곧 K2가 생길 사업장이 있으면 전국 규칙을 먼저 굳히지 않는다", () => {
    const plan = planOf({ shops: [GANA, NARAE], lists: [FEW, WAITING] });
    expect([plan.added, [...plan.unnumbered.values()]]).toEqual([[], ["calculating", "calculating"]]);
  });
});

describe("이 공고에 넣을 수 없는 지역의 사업장", () => {
  const input = { shops: [GANA, NARAE], lists: [K2(GANA), K2(NARAE)], bids: [bidsOf(GANA.firm!, 20), bidsOf(NARAE.firm!, 90, [OTHER_AREA])] };

  test("목록에서는 차례에 들지 않고, 그 사업장에서 공고를 직접 열면 뒤 번호를 받는다", () => {
    const list = planOf(input);
    expect(givenOf(list)).toEqual([[GANA.number, 9940, "learned"]]);
    expect(list.unnumbered).toEqual(new Map([[NARAE.number, "out-of-area"]]));
    const opened = planOf({ ...input, purpose: "open", asked: [NARAE], tickets: stored(list) });
    expect(opened.added).toMatchObject([{ businessNumber: NARAE.number, sequence: 2, cell: 9955, orderingBidCount: 0 }]);
  });

  test("먼저 직접 열어도 차례에 드는 형제가 앞 번호를 받는다", () => {
    expect(givenOf(planOf({ ...input, purpose: "open", asked: [NARAE] })).map(([number]) => number)).toEqual([GANA.number, NARAE.number]);
  });

  test("공고가 올라온 뒤에 이 지역에 넣기 시작한 사업장들은 처음 넣은 순서로 뒤 번호를 받고, 누가 물었는지는 보지 않는다", () => {
    const three = { shops: [GANA, NARAE, DAON], lists: [K2(GANA), K2(NARAE), K2(DAON)] };
    const bids = [
      ...input.bids, bidsOf(DAON.firm!, 90, [OTHER_AREA]),
      laterBidOf(NARAE.firm!, "2026-12-05T05:00:00Z"), laterBidOf(DAON.firm!, "2026-12-05T02:00:00Z"),
    ];
    for (const asked of [[GANA], [NARAE], [DAON, NARAE]]) {
      expect(givenOf(planOf({ ...three, bids, asked }))).toEqual([[GANA.number, 9940, "learned"], [DAON.number, 9955, "learned"], [NARAE.number, 9970, "learned"]]);
    }
  });

  test("투찰 기록이 없으면 운영자가 정한 지역으로 가린다", () => {
    const [here, there] = [shopOf(1, { operatorAreaIds: [AREA] }), shopOf(2, { operatorAreaIds: [OTHER_AREA] })];
    expect(givenOf(planOf({ ...input, shops: [here, there], bids: [] })).map(([number]) => number)).toEqual([here.number]);
  });
});

describe("묶음이 달라진 뒤", () => {
  test("운영자가 옮긴 사업장은 받아 둔 배수를 지키고, 묶음에 새로 온 자리의 차례만 이어 받는다", () => {
    const before = stored(planOf({ shops: [GANA], lists: [K2(GANA)] }));
    const other = stored(planOf({ shops: [{ ...NARAE, workspaceId: 7n }], lists: [K2(NARAE, 9955)] })).map((ticket) => ({ ...ticket, ticketId: 9n }));
    const profiles = [profileOf([GANA]), profileOf([{ ...NARAE, workspaceId: 7n }], 4n), profileOf([DAON])];
    const plan = planOf({ shops: [GANA, NARAE, DAON], lists: [K2(GANA), K2(NARAE), K2(DAON)], profiles, tickets: [...before, ...other] });
    // 나래푸드가 다른 묶음에서 받은 9955를 비켜 다음 값을 받는다.
    expect(plan.added).toMatchObject([{ businessNumber: DAON.number, sequence: 2, cell: 9970 }]);
    expect(plan.tickets.get(NARAE.number)).toMatchObject({ workspaceId: 7n, cell: 9955 });
  });

  test("옮긴 사업장의 공고가 정정되면 원래 묶음의 차례와 배수로 금액만 다시 만들고, 새 묶음의 같은 배수도 바뀌지 않는다", () => {
    const before = stored(planOf({ shops: [GANA], lists: [K2(GANA)] }));
    const other = stored(planOf({ shops: [{ ...NARAE, workspaceId: 7n }], lists: [K2(NARAE)] })).map((ticket) => ({ ...ticket, ticketId: 9n }));
    const profiles = [profileOf([GANA]), profileOf([{ ...NARAE, workspaceId: 7n }], 4n)];
    const plan = planOf({ shops: [GANA, NARAE], lists: [K2(GANA, 9820), K2(NARAE, 9820)], profiles, tickets: [...before, ...other], baseAmount: "20000000" });
    expect(plan.added).toMatchObject([
      { businessNumber: NARAE.number, workspaceId: 7n, sequence: 1, cell: 9940, reason: "carried", amount: { amount: "17892000.00" } },
      { businessNumber: GANA.number, workspaceId: 4n, sequence: 1, cell: 9940, reason: "carried", amount: { amount: "17892000.00" } },
    ]);
  });

  test("켜기 전에 본 공고는 다른 묶음에서 번호를 받은 사업장이 옮겨 와도 형제에게 새 번호를 주지 않는다", () => {
    const other = stored(planOf({ shops: [{ ...NARAE, workspaceId: 7n }], lists: [K2(NARAE)] }));
    const profiles = [profileOf([GANA]), profileOf([{ ...NARAE, workspaceId: 7n }], 4n), profileOf([DAON])];
    const plan = planOf({
      shops: [GANA, NARAE, DAON], lists: [K2(GANA), K2(NARAE), K2(DAON)], profiles, tickets: other, shown: [shownValueOf(1n, GANA.firm!, "89.8200")],
    });
    expect(plan.added).toEqual([]);
    expect(plan.shown.has(GANA.number)).toBe(true);
    expect(plan.unnumbered).toEqual(new Map([[DAON.number, "own"]]));
  });

  test("묶음에서 빠진 사업장이 받은 배수는 다시 나가지 않는다", () => {
    const both = stored(planOf({ shops: [GANA, NARAE], lists: [K2(GANA), K2(NARAE)], bids: [bidsOf(GANA.firm!, 60), bidsOf(NARAE.firm!, 5)] }));
    const plan = planOf({ shops: [GANA, DAON], lists: [K2(GANA), K2(DAON)], tickets: both });
    expect(plan.added).toMatchObject([{ businessNumber: DAON.number, sequence: 3, cell: 9970 }]);
  });

  test("공고가 올라온 뒤에 이용권을 얻은 사업장은 많이 넣었어도 뒤 번호를 받는다", () => {
    const late = profileOf([NARAE]);
    const profiles = [profileOf([GANA]), { ...late, passes: new Map([[4n, [{ startsAt: POSTED_AT.add({ hours: 1 }), endsAt: Temporal.Instant.from("2027-06-01T00:00:00Z") }]]]) }];
    const plan = planOf({ shops: [GANA, NARAE], lists: [K2(GANA), K2(NARAE)], bids: [bidsOf(GANA.firm!, 5), bidsOf(NARAE.firm!, 90)], profiles });
    expect(givenOf(plan).map(([number]) => number)).toEqual([GANA.number, NARAE.number]);
  });
});
