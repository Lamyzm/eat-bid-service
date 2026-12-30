import { describe, expect, test } from "bun:test";
import { canonicalDecimal, krw, Temporal } from "@eatbid/domain";

import { kstMonth, kstMonthOf } from "../../../domain/kst-month";
import { FLOOR_RELATIVE_RATIO_SCALE, floorRelativeRatio } from "../../../domain/market-position-pick";
import { PLANNED_RATIO_DISTRIBUTION } from "../../../domain/planned-ratio-distribution-table";
import { pastSplitOf, pastWinnerOf, splitDecidedAt, submissionTurn, type PastBid, type PastNotice, type PastSplitFirm, type PastSubmission } from "./past-value-split";
import { turnOf } from "./plan-value-split";
import { SplitGain } from "./split-gain";

const won = (amount: string) => krw(canonicalDecimal(amount, 2));
const at = (text: string) => Temporal.Instant.from(text);
const bid = (ratio: string, supplierPartyId: bigint | null = null): PastBid =>
  ({ ratio: floorRelativeRatio(canonicalDecimal(ratio, FLOOR_RELATIVE_RATIO_SCALE)), supplierPartyId });

/** 업체 번호가 71·72·73이면 사업장 번호는 11·12·13이다. */
const firm = (supplierPartyId: bigint, overrides: Partial<PastSplitFirm> = {}): PastSplitFirm => ({
  supplierPartyId, registeredBusinessId: supplierPartyId - 60n, ownCell: 9985, recorded: null, carriedCell: null, elsewhereCell: null, ...overrides,
});
const submitted = (supplierPartyId: bigint, text: string | null): PastSubmission => ({ supplierPartyId, submittedAt: text === null ? null : at(text) });

/** 기초금액 1,000만 원, 예정가격이 기초금액과 같은 공고다. 하한 기준 배수 1이 하한선이다. */
const notice = (overrides: Partial<PastNotice> = {}): PastNotice => ({
  auctionAttemptId: 900n,
  openedMonth: kstMonth("2026-04"),
  baseAmount: won("10000000.00"),
  plannedAmount: won("10000000.00"),
  accountParties: [71n, 72n, 73n],
  bids: [bid("0.99900000"), bid("1.00400000")],
  ...overrides,
});

const rounds = Array.from({ length: 80 }, (_, index) => ({
  competitorRatios: [0.99 + (index % 9) / 1000, 0.996 + (index % 11) / 1000, 1.002 + (index % 4) / 1000]
    .map((ratio) => floorRelativeRatio(canonicalDecimal(ratio.toFixed(FLOOR_RELATIVE_RATIO_SCALE), FLOOR_RELATIVE_RATIO_SCALE))),
}));
const gain = new SplitGain(rounds, PLANNED_RATIO_DISTRIBUTION);

describe("실제로 넣은 순서", () => {
  const firms = [firm(71n), firm(72n), firm(73n)];

  test("먼저 넣은 업체가 앞 번호를 받는다", () => {
    expect(submissionTurn(900n, firms, [
      submitted(71n, "2026-04-02T03:00:00Z"), submitted(72n, "2026-04-02T01:00:00Z"), submitted(73n, "2026-04-02T02:00:00Z"),
    ])).toEqual([12n, 13n, 11n]);
  });

  test("시각이 같으면 앞으로 넣을 공고와 같은 번호 순서를 쓴다", () => {
    const same = [submitted(71n, "2026-04-02T01:00:00Z"), submitted(72n, "2026-04-02T01:00:00Z"), submitted(73n, "2026-04-02T01:00:00Z")];
    for (const auction of [900n, 901n, 902n, 903n]) {
      expect(submissionTurn(auction, firms, same)).toEqual(turnOf(auction, [11n, 12n, 13n], new Set()));
    }
  });

  test("시각을 모르는 업체는 아는 업체 뒤에 선다", () => {
    expect(submissionTurn(900n, firms, [submitted(71n, null), submitted(72n, "2026-04-02T01:00:00Z"), submitted(73n, "2026-04-02T00:00:00Z")]))
      .toEqual([13n, 12n, 11n]);
  });

  test("이 공고에 넣지 않은 업체는 번호를 받지 않는다", () => {
    expect(submissionTurn(900n, firms, [submitted(73n, "2026-04-02T01:00:00Z")])).toEqual([13n]);
  });
});

describe("값을 정할 때 알 수 있던 회차의 기준 달", () => {
  const monthOf = (submissions: readonly PastSubmission[]) => kstMonthOf(splitDecidedAt(at("2026-04-10T02:00:00Z"), submissions));

  test("처음 넣은 시각의 한국 달이다", () => {
    // 2026-03-31 23:30 KST에 넣고 4월에 개찰한 공고다.
    expect(monthOf([submitted(71n, "2026-03-31T14:30:00Z"), submitted(72n, "2026-04-01T02:00:00Z")])).toBe(kstMonth("2026-03"));
  });

  test("시각을 하나도 모르면 개찰 달이다", () => {
    expect(monthOf([submitted(71n, null)])).toBe(kstMonth("2026-04"));
    expect(monthOf([])).toBe(kstMonth("2026-04"));
  });

  test("투찰 시각이 개찰 뒤로 잘못 적혀 있어도 개찰 달을 넘지 않는다", () => {
    expect(monthOf([submitted(71n, "2026-05-20T01:00:00Z")])).toBe(kstMonth("2026-04"));
  });
});

describe("지난 공고의 나눈 값", () => {
  const order = [submitted(71n, "2026-04-02T01:00:00Z"), submitted(72n, "2026-04-02T02:00:00Z"), submitted(73n, "2026-04-02T03:00:00Z")];
  const split = (overrides: Partial<Parameters<typeof pastSplitOf>[0]> = {}) => pastSplitOf({
    notice: notice(), firms: [firm(71n), firm(72n), firm(73n)], submissions: order, reservedCells: [], gainOf: () => gain, ...overrides,
  });

  test("셋이 같은 모델 값이면 처음 넣은 업체가 그 값을 받고 나머지는 다른 값을 받는다", () => {
    const cells = split();
    expect(cells.get(71n)!.cell).toBe(9985);
    expect(new Set([...cells.values()].map((value) => value.cell)).size).toBe(3);
  });

  test("넣은 순서를 뒤집으면 자기 값을 받는 업체도 바뀐다", () => {
    const cells = split({ submissions: [submitted(71n, "2026-04-02T05:00:00Z"), ...order.slice(1)] });
    expect(cells.get(72n)!.cell).toBe(9985);
    expect(cells.get(71n)!.cell).not.toBe(9985);
  });

  test("예정가격과 경쟁을 바꿔 가며 500번 나눠도 낙찰은 공고마다 많아야 한 곳이다", () => {
    let wins = 0;
    for (let index = 0; index < 500; index += 1) {
      const planned = 9_800_000 + (index * 7_919) % 400_000;
      const rivals = [0.982 + ((index * 13) % 40) / 1000, 0.99 + ((index * 29) % 30) / 1000];
      const cells = split({
        notice: notice({
          auctionAttemptId: 900n + BigInt(index),
          plannedAmount: won(`${planned}.00`),
          bids: rivals.map((ratio) => bid(ratio.toFixed(FLOOR_RELATIVE_RATIO_SCALE))),
        }),
      });
      const winners = [...cells.values()].filter((value) => value.won).length;
      expect(winners).toBeLessThanOrEqual(1);
      wins += winners;
    }
    expect(wins).toBeGreaterThan(50);
  });

  test("기록이 있는 업체는 기록한 칸을 그대로 받고 나머지는 그 값을 피한다", () => {
    const cells = split({ firms: [firm(71n), firm(72n, { recorded: { cell: 9970, sequence: 1 } }), firm(73n, { recorded: { cell: 9991, sequence: 2 } })] });
    expect(cells.get(72n)!.cell).toBe(9970);
    expect(cells.get(73n)!.cell).toBe(9991);
    expect([9970, 9991]).not.toContain(cells.get(71n)!.cell);
  });

  test("넣지 않은 업체가 받아 둔 값도 비워 둔다", () => {
    const cells = split({
      notice: notice({ accountParties: [71n, 72n] }),
      firms: [firm(71n), firm(72n), firm(73n, { ownCell: null, recorded: { cell: 9985, sequence: 1 } })],
    });
    expect(cells.has(73n)).toBe(false);
    expect(cells.get(71n)!.cell).not.toBe(9985);
  });

  test("넣지 않은 업체가 기초금액이 바뀌기 전에 받은 칸과 해지한 사업장이 받은 칸도 비워 둔다", () => {
    const entered = notice({ accountParties: [71n, 72n] });
    const carried = split({ notice: entered, firms: [firm(71n), firm(72n), firm(73n, { ownCell: null, carriedCell: 9985 })] });
    const reserved = split({ notice: entered, firms: [firm(71n), firm(72n)], reservedCells: [9985] });
    for (const cells of [carried, reserved]) expect([...cells.values()].map((value) => value.cell)).not.toContain(9985);
  });

  test("모델 값도 기록도 없는 업체는 값을 받지 않고 실제로 넣은 값이 경쟁으로 남는다", () => {
    const real = bid("0.99840000", 73n);
    const rivals = { plannedAmount: won("9980000.00"), bids: [real, bid("1.00400000")] };
    const firms = [firm(71n), firm(72n), firm(73n, { ownCell: null })];
    const cells = split({ notice: notice(rivals), firms });
    expect(cells.has(73n)).toBe(false);
    expect(cells.get(71n)).toEqual({ cell: 9985, won: false });
    // 같은 업체가 값을 받으면 실제 투찰은 빠지고 나눈 값끼리 견준다.
    const everyone = split({ notice: notice(rivals), firms: [firm(71n), firm(72n), firm(73n)] });
    expect([...everyone.values()].filter((value) => value.won)).toHaveLength(1);
  });

  test("지난 회차가 모자라도 서로 다른 값을 받는다", () => {
    const cells = split({ gainOf: () => null });
    expect(new Set([...cells.values()].map((value) => value.cell)).size).toBe(3);
  });
});

describe("나눈 값을 함께 넣었을 때의 낙찰", () => {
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
