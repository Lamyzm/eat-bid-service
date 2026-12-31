import { describe, expect, test } from "bun:test";
import { canonicalDecimal, krw } from "@eatbid/domain";

import { pastGroupOf, pastTicketOf, PAST_BASE, PAST_OWN_CELL } from "../../../../../../fixtures/past-splits.fixture";
import { profileOf, shopOf } from "../../../../../../fixtures/ticket-values.fixture";
import { needsLists, needsOrder, pastGroupsOf, pastRoundOf, valuesWithoutNotice, type PastSplitTarget } from "./past-rounds";
import { ticketGroupsOf } from "./ticket-group";

const AUCTION = 900n;
const GROUP = pastGroupOf([71n, 72n, 73n]);
const targetOf = (...parties: readonly bigint[]): PastSplitTarget =>
  ({ auctionAttemptId: AUCTION, baseAmount: PAST_BASE, own: new Map(parties.map((party) => [party, { cell: PAST_OWN_CELL, won: true }])) });

describe("지난 공고에서 함께 값을 정할 업체", () => {
  test("업체로 이어지지 않은 번호는 빼고, 번호가 둘인 업체는 한 번만 둔다", () => {
    const shops = [shopOf(1), shopOf(2, { firm: null }), shopOf(3, { firm: 501n })];
    const groups = pastGroupsOf(ticketGroupsOf(shops.map((shop) => profileOf([shop])), shops.map((shop) => shop.number)).all);
    expect(groups).toEqual([{ workspaceId: 4n, firms: [{ supplierPartyId: 501n, businessNumbers: [shops[0]!.number, shops[2]!.number] }] }]);
  });

  test("업체 하나의 두 번호가 다른 묶음에 있어도 한 묶음에만 둔다", () => {
    const shops = [shopOf(1), shopOf(2, { firm: 501n, workspaceId: 5n }), shopOf(3, { workspaceId: 5n })];
    const groups = pastGroupsOf(ticketGroupsOf(shops.map((shop) => profileOf([shop])), shops.map((shop) => shop.number)).all);
    expect(groups.map((group) => group.firms.map((firm) => firm.supplierPartyId))).toEqual([[501n], [503n]]);
  });
});

describe("지난 공고에서 받은 번호", () => {
  const roundOf = (tickets: Parameters<typeof pastRoundOf>[2], target = targetOf(71n, 72n, 73n)) => pastRoundOf([GROUP], target, tickets).groups[0]!;
  const ticketsIn = (group: ReturnType<typeof roundOf>) => group.firms.map((firm) => firm.ticket?.cell ?? null);
  const EARLIER = krw(canonicalDecimal("9000000.00", 2));

  test("이 기초금액의 번호를 쓰고, 없으면 정정되기 전 마지막 번호의 배수를 쓴다", () => {
    const group = roundOf([
      pastTicketOf(AUCTION, 71n, 9961, 1, { baseAmount: EARLIER }), pastTicketOf(AUCTION, 72n, 9976, 2, { baseAmount: EARLIER }),
      pastTicketOf(AUCTION, 71n, 9964, 1),
    ]);
    expect(ticketsIn(group)).toEqual([9964, 9976, null]);
    expect(group.givenCells).toEqual([9964, 9976]);
  });

  test("다른 묶음에서 받은 번호도 그 사업자번호의 번호이고, 이 묶음에서 빠진 사업장의 칸은 나간 칸으로 남는다", () => {
    const group = roundOf([
      pastTicketOf(AUCTION, 71n, 9961, 1, { workspaceId: 5n }),
      pastTicketOf(AUCTION, 88n, 9976, 1),
    ]);
    expect(ticketsIn(group)).toEqual([9961, null, null]);
    expect([...group.givenCells].sort()).toEqual([9961, 9976]);
    // 목록은 이 묶음에서 처음 나간 번호의 것이다.
    expect(group.basisSupplierPartyId).toBe(88n);
  });

  test("전국 규칙으로 받은 번호는 K2 값이라고 말하지 않는다", () => {
    const group = roundOf([pastTicketOf(AUCTION, 71n, 9998, 1, { method: "national-rule", basisSupplierPartyId: null })]);
    expect(group.firms[0]!.ticket).toEqual({ cell: 9998, modelId: "national" });
    expect(group.basisSupplierPartyId).toBeNull();
  });
});

describe("공고 사실을 더 읽을지 정하기", () => {
  const roundOf = (target: PastSplitTarget, ...tickets: Parameters<typeof pastRoundOf>[2]) => pastRoundOf([GROUP], target, tickets);

  test("한 곳만 값이 있고 그 값이 K2 그대로면 재생 성적의 값과 낙찰을 쓴다", () => {
    const own = { cell: PAST_OWN_CELL, won: true, modelId: "k2" as const };
    expect(valuesWithoutNotice(roundOf(targetOf(72n)))).toEqual({ values: new Map([[72n, { ...own, ticketed: false }]]), settled: true });
    expect(valuesWithoutNotice(roundOf(targetOf(72n), pastTicketOf(AUCTION, 72n, PAST_OWN_CELL, 1))))
      .toEqual({ values: new Map([[72n, { ...own, ticketed: true }]]), settled: true });
    expect(valuesWithoutNotice(roundOf(targetOf()))).toEqual({ values: new Map(), settled: true });
  });

  test("값이 둘 이상이거나 받은 칸이 K2와 다르거나 빠진 사업장의 칸이 있으면 답을 모른다", () => {
    expect(valuesWithoutNotice(roundOf(targetOf(71n, 72n)))).toBeNull();
    expect(valuesWithoutNotice(roundOf(targetOf(72n), pastTicketOf(AUCTION, 72n, 9961, 1)))).toBeNull();
    expect(valuesWithoutNotice(roundOf(targetOf(), pastTicketOf(AUCTION, 72n, 9961, 1)))).toBeNull();
    expect(valuesWithoutNotice(roundOf(targetOf(72n), pastTicketOf(AUCTION, 88n, PAST_OWN_CELL, 1)))).toBeNull();
  });

  test("차례는 번호 없는 업체가 둘 이상일 때만, 값 목록은 자기 K2로 끝나지 않을 때만 읽는다", () => {
    const [one, two] = [roundOf(targetOf(71n)), roundOf(targetOf(71n, 72n))];
    const beside = roundOf(targetOf(71n, 72n), pastTicketOf(AUCTION, 72n, 9961, 1));
    const everyone = roundOf(targetOf(71n, 72n), pastTicketOf(AUCTION, 71n, 9961, 1), pastTicketOf(AUCTION, 72n, 9976, 2));
    expect([one, two, beside, everyone].map((round) => [needsOrder(round), needsLists(round)]))
      .toEqual([[false, false], [true, true], [false, true], [false, false]]);
  });
});
