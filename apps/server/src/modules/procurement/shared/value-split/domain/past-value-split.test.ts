import { describe, expect, test } from "bun:test";
import { canonicalDecimal, krw } from "@eatbid/domain";

import { FLOOR_RELATIVE_RATIO_SCALE, floorRelativeRatio } from "../../../domain/market-position-pick";
import { pastValuesOf, pastWinnerOf, type PastBid, type PastFirm, type PastGroupRound, type PastNotice, type PastRoundValues } from "./past-value-split";

const won = (amount: string) => krw(canonicalDecimal(amount, 2));
const bid = (ratio: string, supplierPartyId: bigint | null = null): PastBid =>
  ({ ratio: floorRelativeRatio(canonicalDecimal(ratio, FLOOR_RELATIVE_RATIO_SCALE)), supplierPartyId });

const K2 = 9985;
const listFrom = (cell: number) => Array.from({ length: 20 }, (_, index) => cell + index * 15);
/** 업체 번호가 71이면 사업자번호는 9000000071이다. K2와 목록이 있고 번호는 없다. */
const firm = (supplierPartyId: bigint, overrides: Partial<PastFirm> = {}): PastFirm => ({
  supplierPartyId, businessNumber: `90000000${supplierPartyId}`, ticket: null, own: { cell: K2, won: true }, cells: listFrom(K2), ...overrides,
});
const ticket = (cell: number, modelId: "k2" | "national" = "k2") => ({ cell, modelId });
const group = (firms: readonly PastFirm[], overrides: Partial<PastGroupRound> = {}): PastGroupRound => ({
  firms, givenCells: firms.flatMap((entry) => entry.ticket === null ? [] : [entry.ticket.cell]), basisSupplierPartyId: null, ...overrides,
});

/** 기초금액 1,000만 원, 예정가격이 기초금액과 같은 공고다. 하한 기준 배수 1이 하한선이다. */
const notice = (overrides: Partial<PastNotice> = {}): PastNotice => ({
  auctionAttemptId: 900n,
  baseAmount: won("10000000.00"),
  plannedAmount: won("10000000.00"),
  enteredParties: [71n, 72n, 73n],
  bids: [bid("0.99900000"), bid("1.00400000")],
  ...overrides,
});
/** 73이 이 지역에 가장 많이 넣었고, 나머지는 그 절반도 넣지 않았다. */
const COUNTS = new Map([[71n, 10], [72n, 30], [73n, 100]]);

type Overrides = Partial<Parameters<typeof pastValuesOf>[0]>;
const answerOf = (groups: readonly PastGroupRound[], overrides: Overrides = {}) =>
  pastValuesOf({ notice: notice(), groups, bidCountOf: (party) => COUNTS.get(party) ?? 0, ...overrides });
function valuesOf(groups: readonly PastGroupRound[], overrides?: Overrides): PastRoundValues {
  const values = answerOf(groups, overrides);
  if (values === null) throw new Error("값을 정하지 못했다");
  return values;
}
const cellsIn = (values: PastRoundValues) => Object.fromEntries([...values].map(([party, value]) => [String(party), value.cell]));
const winnersIn = (values: PastRoundValues) => [...values].filter(([, value]) => value.won).map(([party]) => party);

describe("번호를 받지 않은 지난 공고의 값", () => {
  const three = group([firm(71n), firm(72n), firm(73n)]);

  test("이 지역·품목에 많이 넣은 업체가 자기 K2를 받고, 다음 업체는 그 업체의 목록에서 차례로 받는다", () => {
    const given = valuesOf([group([firm(71n), firm(72n), firm(73n, { own: { cell: 10010, won: false }, cells: listFrom(10010) })])]);
    expect(cellsIn(given)).toEqual({ 73: 10010, 72: 10025, 71: 10040 });
  });

  test("넣은 횟수가 비슷하면 공고마다 돌아가며 첫 값을 받는다", () => {
    const first = new Set(Array.from({ length: 30 }, (_, index) => {
      const values = valuesOf([three], { notice: notice({ auctionAttemptId: 900n + BigInt(index) }), bidCountOf: () => 40 });
      return [...values].find(([, value]) => value.cell === K2)![0];
    }));
    expect(first).toEqual(new Set([71n, 72n, 73n]));
  });

  test("넣지 않은 업체와 K2가 없는 업체는 값이 없고, K2가 없는 업체의 실제 투찰은 경쟁으로 남는다", () => {
    const rivals = { plannedAmount: won("9980000.00"), bids: [bid("0.99840000", 72n), bid("1.00400000")] };
    const values = valuesOf([group([firm(71n), firm(72n, { own: null, cells: null }), firm(73n)])], {
      notice: notice({ ...rivals, enteredParties: [71n, 72n] }),
    });
    expect([...values]).toEqual([[71n, { cell: K2, modelId: "k2", won: false, ticketed: false }]]);
    // 같은 업체가 값을 받으면 실제 투찰은 빠지고 받은 값끼리 견준다.
    expect(winnersIn(valuesOf([three], { notice: notice(rivals) }))).toHaveLength(1);
  });

  test("예정가격과 경쟁을 바꿔 가며 500번 정해도 값은 모두 다르고 낙찰은 많아야 한 곳이다", () => {
    let wins = 0;
    for (let index = 0; index < 500; index += 1) {
      const rivals = [0.982 + ((index * 13) % 40) / 1000, 0.99 + ((index * 29) % 30) / 1000];
      const values = valuesOf([three], {
        notice: notice({
          auctionAttemptId: 900n + BigInt(index),
          plannedAmount: won(`${9_800_000 + (index * 7_919) % 400_000}.00`),
          bids: rivals.map((ratio) => bid(ratio.toFixed(FLOOR_RELATIVE_RATIO_SCALE))),
        }),
      });
      expect(new Set([...values.values()].map((value) => value.cell)).size).toBe(3);
      const winners = winnersIn(values).length;
      expect(winners).toBeLessThanOrEqual(1);
      wins += winners;
    }
    expect(wins).toBeGreaterThan(50);
  });

  test("재생 작업이 목록을 아직 만들지 않아 값을 정하지 못한 업체가 있으면 답이 없다", () => {
    expect(answerOf([group([firm(71n), firm(72n), firm(73n, { cells: null })])])).toBeNull();
    // 첫 업체의 목록만 있으면 정할 수 있다. 다른 업체의 목록은 쓰지 않는다.
    expect(valuesOf([group([firm(71n, { cells: null }), firm(72n, { cells: null }), firm(73n)])]).size).toBe(3);
    // 한 곳만 넣었으면 목록이 없어도 자기 K2다.
    expect(cellsIn(valuesOf([group([firm(71n, { cells: null }), firm(72n), firm(73n)])], { notice: notice({ enteredParties: [71n] }) }))).toEqual({ 71: K2 });
  });
});

describe("번호를 받은 지난 공고의 값", () => {
  test("받은 번호의 칸 그대로이고, 재생 성적이 없거나 그 뒤 K2가 바뀌었어도 같다", () => {
    const given = valuesOf([group([
      firm(71n, { ticket: ticket(9961), own: { cell: 10010, won: true } }),
      firm(72n, { ticket: ticket(9976), own: null, cells: null }),
      firm(73n, { ticket: ticket(9991, "national"), own: null, cells: null }),
    ])]);
    expect(cellsIn(given)).toEqual({ 71: 9961, 72: 9976, 73: 9991 });
    expect([...given.values()].map((value) => [value.modelId, value.ticketed])).toEqual([["k2", true], ["k2", true], ["national", true]]);
  });

  test("번호를 받았어도 넣지 않은 공고에는 값이 없다", () => {
    const given = valuesOf([group([firm(71n, { ticket: ticket(9961) }), firm(72n, { ticket: ticket(9976) })])], { notice: notice({ enteredParties: [72n] }) });
    expect(cellsIn(given)).toEqual({ 72: 9976 });
  });

  test("번호 없이 넣은 업체는 이미 나간 칸을 비켜, 처음 나간 번호의 목록에서 이어 받는다", () => {
    const ticketed = firm(71n, { ticket: ticket(10010), own: { cell: 10010, won: true }, cells: listFrom(10010) });
    const given = valuesOf([group([ticketed, firm(72n), firm(73n)], { givenCells: [10010, 10025], basisSupplierPartyId: 71n })]);
    expect(cellsIn(given)).toEqual({ 71: 10010, 73: 10040, 72: 10055 });
  });

  test("목록을 낸 업체가 이 공고에 넣지 않았으면 남은 업체 가운데 첫 업체의 목록을 쓴다", () => {
    const given = valuesOf([group([firm(71n, { ticket: ticket(K2) }), firm(72n), firm(73n)], { basisSupplierPartyId: 71n })], {
      notice: notice({ enteredParties: [72n, 73n] }),
    });
    expect(cellsIn(given)).toEqual({ 73: K2 + 15, 72: K2 + 30 });
  });

  test("함께 넣은 업체의 값을 목록이 없어 정하지 못하면, 번호를 받은 업체의 낙찰도 뒤집힐 수 있어 답이 없다", () => {
    const beside = (cell: number) => [group([firm(71n, { ticket: ticket(cell) }), firm(72n, { cells: null })])];
    expect(answerOf(beside(K2))).toBeNull();
    // 자기 K2가 나간 칸과 겹치지 않으면 목록이 없어도 정해진다.
    expect(cellsIn(valuesOf(beside(K2 + 15)))).toEqual({ 71: K2 + 15, 72: K2 });
  });
});

describe("한 계정의 사업장이 두 묶음에 있을 때", () => {
  const groups = [group([firm(71n)]), group([firm(72n), firm(73n)])];

  test("묶음끼리는 같은 값을 받을 수 있어도 낙찰은 한 곳이고, 묻는 순서가 바뀌어도 같은 곳이다", () => {
    const wide = { notice: notice({ plannedAmount: won("9900000.00"), bids: [bid("1.00400000")] }) };
    const given = valuesOf(groups, wide);
    expect(cellsIn(given)).toEqual({ 71: K2, 73: K2, 72: K2 + 15 });
    expect(winnersIn(given)).toEqual([71n]);
    expect(valuesOf([...groups].reverse(), wide)).toEqual(given);
    // 한 묶음만 있는 계정에서는 그 묶음 안에서 낙찰을 정한다. 값은 같다.
    const alone = valuesOf([groups[1]!], wide);
    expect([cellsIn(alone), winnersIn(alone)]).toEqual([{ 73: K2, 72: K2 + 15 }, [73n]]);
  });
});

describe("값들을 함께 넣었을 때의 낙찰", () => {
  const amounts = (...entries: readonly (readonly [bigint, string])[]) => new Map(entries);

  test("하한 위 값 가운데 가장 낮은 값이 낙찰이다", () => {
    expect(pastWinnerOf(notice(), amounts([71n, "9010000.00"], [72n, "9020000.00"]))).toBe(71n);
  });

  test("하한에 닿으면 하한 위이고 1원이라도 모자라면 미달이다", () => {
    expect(pastWinnerOf(notice(), amounts([71n, "9000000.00"]))).toBe(71n);
    expect(pastWinnerOf(notice(), amounts([71n, "8999999.00"]))).toBeNull();
    expect(pastWinnerOf(notice(), amounts([71n, "8999999.00"], [72n, "9000001.00"]))).toBe(72n);
  });

  test("다른 업체가 하한 위에서 더 낮게 넣었으면 낙찰이 아니고 같은 값이면 낙찰로 센다", () => {
    const rivals = notice({ bids: [bid("1.00100000")] });
    expect(pastWinnerOf(rivals, amounts([71n, "9009001.00"]))).toBeNull();
    expect(pastWinnerOf(rivals, amounts([71n, "9009000.00"]))).toBe(71n);
  });

  test("하한에 못 미친 다른 업체의 투찰은 견주지 않는다", () => {
    expect(pastWinnerOf(notice({ bids: [bid("0.99999999")] }), amounts([71n, "9040000.00"]))).toBe(71n);
  });

  test("값을 받은 업체가 실제로 넣은 투찰은 빼고 견준다", () => {
    const rivals = notice({ bids: [bid("1.00100000", 71n), bid("1.00200000", 72n)] });
    expect(pastWinnerOf(rivals, amounts([71n, "9030000.00"]))).toBeNull();
    expect(pastWinnerOf(rivals, amounts([71n, "9030000.00"], [72n, "9040000.00"]))).toBe(71n);
  });
});
