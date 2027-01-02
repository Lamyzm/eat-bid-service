import { describe, expect, test } from "bun:test";
import { canonicalDecimal, krw } from "@eatbid/domain";

import { pastFirms, pastTicketOf, PAST_BASE, PAST_OWN_CELL, seenLineOf } from "../../../../../../fixtures/past-splits.fixture";
import { needsLists, needsOrder, pastFirmsOf, pastRoundOf, valuesWithoutNotice, type PastSplitTarget } from "./past-rounds";

const AUCTION = 900n;
const FIRMS = pastFirms([71n, 72n, 73n]);
const targetOf = (...parties: readonly bigint[]): PastSplitTarget =>
  ({ auctionAttemptId: AUCTION, baseAmount: PAST_BASE, own: new Map(parties.map((party) => [party, { cell: PAST_OWN_CELL, won: true }])) });

describe("지난 공고에서 함께 값을 정할 업체", () => {
  test("업체로 이어지지 않은 번호는 빼고, 번호가 둘인 업체는 한 번만 둔다", () => {
    const linked = (supplierPartyId: bigint) => ({ kind: "linked" as const, supplierPartyId });
    expect(pastFirmsOf([
      { businessNumber: "9000000003", supplier: linked(501n) },
      { businessNumber: "9000000002", supplier: { kind: "unobserved" } },
      { businessNumber: "9000000001", supplier: linked(501n) },
    ])).toEqual([{ supplierPartyId: 501n, businessNumbers: ["9000000001", "9000000003"] }]);
  });
});

/** 번호마다 그 사업장의 화면이 마감 전에 보인 줄이다. */
const seenAll = (tickets: Parameters<typeof pastRoundOf>[2]) => tickets.map((ticket) => seenLineOf(ticket, ticket.registeredBusinessId + 60n));

describe("지난 공고에서 받은 번호", () => {
  const roundOf = (tickets: Parameters<typeof pastRoundOf>[2], target = targetOf(71n, 72n, 73n), seen: Parameters<typeof pastRoundOf>[3] = seenAll(tickets)) =>
    pastRoundOf(FIRMS, target, tickets, seen).account;
  const ticketsIn = (account: ReturnType<typeof roundOf>) => account.firms.map((firm) => firm.ticket?.cell ?? null);
  const EARLIER = krw(canonicalDecimal("9000000.00", 2));

  test("이 기초금액의 번호를 쓰고, 없으면 정정되기 전 마지막 번호의 배수를 쓴다", () => {
    const account = roundOf([
      pastTicketOf(AUCTION, 71n, 9961, 1, { baseAmount: EARLIER }), pastTicketOf(AUCTION, 72n, 9976, 2, { baseAmount: EARLIER }),
      pastTicketOf(AUCTION, 71n, 9964, 1),
    ]);
    expect(ticketsIn(account)).toEqual([9964, 9976, null]);
    expect(account.givenCells).toEqual([9964, 9976]);
  });

  test("목록은 이 공고에서 처음 나간 번호의 것이다", () => {
    const account = roundOf([
      pastTicketOf(AUCTION, 72n, 9976, 1, { basisSupplierPartyId: 88n }),
      pastTicketOf(AUCTION, 71n, 9961, 2, { basisSupplierPartyId: 88n }),
    ]);
    expect(ticketsIn(account)).toEqual([9961, 9976, null]);
    // 목록을 낸 업체가 다른 고객의 업체여도 그대로 둔다. 이 계정에 그 업체가 없으므로 번호 없는 업체는 자기 업체의 목록을 쓴다.
    expect(account.basisSupplierPartyId).toBe(88n);
  });

  test("전국 규칙으로 받은 번호는 K2 값이라고 말하지 않는다", () => {
    const account = roundOf([pastTicketOf(AUCTION, 71n, 9998, 1, { method: "national-rule", basisSupplierPartyId: null })]);
    expect(account.firms[0]!.ticket).toEqual({ cell: 9998, modelId: "national" });
    expect(account.basisSupplierPartyId).toBeNull();
  });

  test("K2가 없는 업체의 번호는 이 계정이 본 적이 있을 때만 값이다. 다른 고객이 연 공고에만 값이 보이면 그 고객이 있다는 사실이 드러난다(#1594)", () => {
    const ticket = pastTicketOf(AUCTION, 72n, 9976, 1);
    const target = targetOf(71n);
    expect(ticketsIn(roundOf([ticket], target, []))).toEqual([null, null, null]);
    expect(ticketsIn(roundOf([ticket], target, [seenLineOf(ticket, 71n)]))).toEqual([null, null, null]);
    expect(ticketsIn(roundOf([ticket], target, [seenLineOf(ticket, 72n)]))).toEqual([null, 9976, null]);
    // 업체로 이어지기 전에 본 번호의 줄은 업체가 비어 있다. 첫 투찰이 명단에 실려 이어진 뒤에도 본 값이다.
    expect(ticketsIn(roundOf([ticket], target, [{ ...seenLineOf(ticket, 72n), supplierPartyId: null }]))).toEqual([null, 9976, null]);
    // 이 계정이 다른 번호를 본 공고에서는, 값으로 내지 않는 번호도 이 계정의 사업장이 받은 것이라 다른 업체의 값을 정할 때 비켜 간다.
    const sibling = pastTicketOf(AUCTION, 71n, 9961, 2);
    const opened = roundOf([ticket, sibling], target, [seenLineOf(sibling, 71n)]);
    expect([ticketsIn(opened), opened.givenCells]).toEqual([[9961, null, null], [9976, 9961]]);
  });

  test("이 계정이 번호를 하나도 보지 않은 공고는 K2가 있는 업체도 번호가 없는 공고와 똑같다. 하나라도 봤으면 보지 않은 형제의 번호도 쓴다(#1594)", () => {
    const tickets = [pastTicketOf(AUCTION, 71n, 9961, 1, { basisSupplierPartyId: 88n }), pastTicketOf(AUCTION, 72n, 9976, 2, { basisSupplierPartyId: 88n })];
    const untouched = roundOf([]);
    expect(roundOf(tickets, undefined, [])).toEqual(untouched);
    // 번호와 방식이나 비율이 다른 줄만 봤을 때도 같다.
    const [first, second] = tickets.map((ticket) => seenLineOf(ticket, ticket.registeredBusinessId + 60n));
    const others = [{ ...first!, method: "national-rule" }, { ...second!, baseRelativeRate: first!.baseRelativeRate, method: "segment-pick" }];
    expect(roundOf(tickets, undefined, others)).toEqual(untouched);
    const opened = roundOf(tickets, undefined, [second!]);
    expect([ticketsIn(opened), opened.givenCells, opened.basisSupplierPartyId]).toEqual([[9961, 9976, null], [9961, 9976], 88n]);
  });

  test("계정 전체에 보인 전국 규칙 값은 번호를 본 기록으로 세지 않는다. 그 값 그대로를 받은 사업장만 본 값으로 낸다(#1594)", () => {
    const national = pastTicketOf(AUCTION, 73n, 9998, 1, { method: "national-rule", methodVersion: "national-rule-1", basisSupplierPartyId: null });
    const k2 = pastTicketOf(AUCTION, 71n, 9961, 2, { basisSupplierPartyId: 88n });
    const account = roundOf([national, k2], targetOf(71n, 72n), [seenLineOf(national, null)]);
    expect([ticketsIn(account), account.givenCells, account.basisSupplierPartyId]).toEqual([[null, null, 9998], [9998], null]);
  });
});

describe("공고 사실을 더 읽을지 정하기", () => {
  const roundOf = (target: PastSplitTarget, ...tickets: Parameters<typeof pastRoundOf>[2]) =>
    pastRoundOf(FIRMS, target, tickets, seenAll(tickets));

  test("한 곳만 값이 있고 그 값이 K2 그대로면 재생 성적의 값과 낙찰을 쓴다", () => {
    const own = { cell: PAST_OWN_CELL, won: true, modelId: "k2" as const };
    expect(valuesWithoutNotice(roundOf(targetOf(72n)))).toEqual(new Map([[72n, { ...own, ticketed: false }]]));
    expect(valuesWithoutNotice(roundOf(targetOf(72n), pastTicketOf(AUCTION, 72n, PAST_OWN_CELL, 1))))
      .toEqual(new Map([[72n, { ...own, ticketed: true }]]));
    expect(valuesWithoutNotice(roundOf(targetOf()))).toEqual(new Map());
  });

  test("값이 둘 이상이거나 받은 칸이 K2와 다르면 답을 모른다", () => {
    expect(valuesWithoutNotice(roundOf(targetOf(71n, 72n)))).toBeNull();
    expect(valuesWithoutNotice(roundOf(targetOf(72n), pastTicketOf(AUCTION, 72n, 9961, 1)))).toBeNull();
    expect(valuesWithoutNotice(roundOf(targetOf(), pastTicketOf(AUCTION, 72n, 9961, 1)))).toBeNull();
  });

  test("차례는 번호 없는 업체가 둘 이상일 때만, 값 목록은 자기 K2로 끝나지 않을 때만 읽는다", () => {
    const [one, two] = [roundOf(targetOf(71n)), roundOf(targetOf(71n, 72n))];
    const beside = roundOf(targetOf(71n, 72n), pastTicketOf(AUCTION, 72n, 9961, 1));
    const everyone = roundOf(targetOf(71n, 72n), pastTicketOf(AUCTION, 71n, 9961, 1), pastTicketOf(AUCTION, 72n, 9976, 2));
    expect([one, two, beside, everyone].map((round) => [needsOrder(round), needsLists(round)]))
      .toEqual([[false, false], [true, true], [false, true], [false, false]]);
  });
});
