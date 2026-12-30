import { describe, expect, test } from "bun:test";

import type { MarketRound } from "../../../domain/market-position-pick";
import { PLANNED_RATIO_DISTRIBUTION } from "../../../domain/planned-ratio-distribution-table";
import { planValueSplit, turnOf, type SplitPlanInput } from "./plan-value-split";
import { SplitGain } from "./split-gain";

const rounds = Array.from({ length: 40 }, (_, index) => ({
  competitorRatios: [0.991 + (index % 7) / 1000, 0.997 + (index % 5) / 2000, 1.003].map((ratio) => String(ratio)),
}) as unknown as MarketRound);
const gain = new SplitGain(rounds, PLANNED_RATIO_DISTRIBUTION);
const IDS = [11n, 12n, 13n, 14n, 15n, 16n, 17n, 18n, 19n, 20n];
const NONE: ReadonlySet<bigint> = new Set();
const RULE = [9925, 9970, 10000];
/** 기초금액 100만 원, 하한 90%다. 칸 하나가 90원이라 금액이 겹치지 않는다. */
const fine = (cell: number) => String(Math.ceil((900_000 * cell) / 10_000));

function plan(overrides: Partial<Omit<SplitPlanInput, "turn">> & { businessIds?: readonly bigint[]; own?: Readonly<Record<string, number>>; carried?: Readonly<Record<string, number>>; elsewhere?: Readonly<Record<string, number>> } = {}) {
  const businessIds = overrides.businessIds ?? IDS;
  return planValueSplit({
    turn: turnOf(900n, businessIds, NONE),
    firstBusinessId: null,
    unassigned: businessIds.map((id) => ({
      registeredBusinessId: id, ownCell: overrides.own?.[String(id)] ?? null, carriedCell: overrides.carried?.[String(id)] ?? null,
      elsewhereCell: overrides.elsewhere?.[String(id)] ?? null,
    })),
    takenCells: [],
    ruleCells: RULE,
    amountOf: fine,
    gainOf: () => null,
    ...overrides,
  });
}
const everyone = (cell: number) => Object.fromEntries(IDS.map((id) => [String(id), cell]));

describe("한 공고의 번호 순서", () => {
  test("같은 공고는 늘 같은 순서이고 등록 순을 돌린 것이다", () => {
    const turn = turnOf(900n, IDS, NONE);
    expect(turnOf(900n, IDS, NONE)).toEqual(turn);
    const start = IDS.indexOf(turn[0]!);
    expect(turn).toEqual([...IDS.slice(start), ...IDS.slice(0, start)]);
  });

  test("잇단 공고 3천 건에서 사업장마다 첫 번호를 받는 횟수가 고르다", () => {
    const counts = new Map(IDS.map((id) => [id, 0]));
    for (let auction = 5_000_000n; auction < 5_003_000n; auction += 1n) {
      const head = turnOf(auction, IDS, NONE)[0]!;
      counts.set(head, counts.get(head)! + 1);
    }
    for (const count of counts.values()) {
      expect(count).toBeGreaterThan(240);
      expect(count).toBeLessThan(360);
    }
  });
});

describe("최근 1년에 넣은 사업장이 있는 공고의 번호 순서", () => {
  const recent = new Set([13n, 17n, 20n]);

  test("넣은 사업장이 모두 앞에 서고 두 묶음 안에서는 각각 등록 순을 돌린 것이다", () => {
    for (let auction = 900n; auction < 930n; auction += 1n) {
      const turn = turnOf(auction, IDS, recent);
      expect(new Set(turn.slice(0, 3))).toEqual(recent);
      expect(turn.slice(3)).toEqual([...turnOf(auction, IDS.filter((id) => !recent.has(id)), NONE)]);
      expect(turn.slice(0, 3)).toEqual([...turnOf(auction, [13n, 17n, 20n], NONE)]);
    }
  });

  test("잇단 공고 3천 건에서 넣은 사업장끼리 첫 번호를 받는 횟수가 고르고 나머지는 첫 번호를 받지 않는다", () => {
    const counts = new Map(IDS.map((id) => [id, 0]));
    for (let auction = 5_000_000n; auction < 5_003_000n; auction += 1n) {
      const head = turnOf(auction, IDS, recent)[0]!;
      counts.set(head, counts.get(head)! + 1);
    }
    for (const [id, count] of counts) {
      if (!recent.has(id)) expect(count).toBe(0);
      else expect(Math.abs(count - 1000)).toBeLessThan(120);
    }
  });
});

describe("한 계정의 공고별 배정", () => {
  test("첫 번호 사업장은 자기 값을 받고 나머지는 앞선 값들 위에서 고른 서로 다른 값을 받는다", () => {
    const planned = plan({ own: everyone(9956), gainOf: () => gain });
    const turn = turnOf(900n, IDS, NONE);
    expect(planned.map((entry) => entry.registeredBusinessId)).toEqual([...turn]);
    expect(planned[0]).toEqual({ registeredBusinessId: turn[0]!, cell: 9956, reason: "own", basisBusinessId: null });
    const taken = [9956];
    for (const entry of planned.slice(1)) {
      expect(entry).toMatchObject({ reason: "next", basisBusinessId: turn[0]!, cell: gain.next(taken, () => false)! });
      taken.push(entry.cell);
    }
    expect(new Set(planned.map((entry) => fine(entry.cell))).size).toBe(IDS.length);
  });

  test("기초금액이 작아 이웃 칸들이 같은 금액으로 올라가도 금액이 겹치지 않는다", () => {
    const coarse = (cell: number) => String(Math.ceil((2_000 * cell) / 10_000));
    const planned = plan({ own: everyone(9956), gainOf: () => gain, amountOf: coarse });
    expect(planned).toHaveLength(IDS.length);
    expect(new Set(planned.map((entry) => coarse(entry.cell))).size).toBe(IDS.length);
  });

  test("첫 번호 사업장에 자기 값이 없으면 번호 순서로 처음 만나는 자기 값이 첫 값이다", () => {
    const turn = turnOf(900n, IDS, NONE);
    const planned = plan({ own: { [String(turn[3]!)]: 9942 }, gainOf: (id) => id === turn[3] ? gain : null });
    expect(planned[0]).toMatchObject({ registeredBusinessId: turn[3]!, cell: 9942, reason: "own" });
    expect(planned.slice(1).every((entry) => entry.basisBusinessId === turn[3])).toBe(true);
    expect(planned).toHaveLength(IDS.length);
  });

  test("자기 값이 아무도 없으면 전국 규칙 값을 순서대로 쓰고 모자라면 그 사이를 나눈다", () => {
    const planned = plan();
    expect(planned.slice(0, 3).map((entry) => [entry.cell, entry.reason])).toEqual([[9925, "own"], [9970, "next"], [10000, "next"]]);
    expect(planned).toHaveLength(IDS.length);
    expect(new Set(planned.map((entry) => entry.cell)).size).toBe(IDS.length);
  });

  test("줄 값이 하나도 없는 공고는 배정하지 않는다", () => {
    expect(plan({ ruleCells: [] })).toEqual([]);
  });

  test("이미 배정한 값이 있으면 나중에 등록한 사업장은 그 위의 다음 값을 받는다", () => {
    const planned = plan({
      own: everyone(9956), gainOf: () => gain, takenCells: [9956, 9990],
      unassigned: [{ registeredBusinessId: 20n, ownCell: 9956, carriedCell: null, elsewhereCell: null }],
    });
    expect(planned).toEqual([{ registeredBusinessId: 20n, cell: gain.next([9956, 9990], () => false)!, reason: "next", basisBusinessId: expect.any(BigInt) }]);
  });

  test("나중에 연 사업장의 다음 값은 첫 값을 받은 사업장의 회차로 고르고, 그 회차가 없으면 번호 순서로 찾는다", () => {
    const only = { registeredBusinessId: 20n, ownCell: 9956, carriedCell: null, elsewhereCell: null };
    const planned = plan({ gainOf: (id) => id === 13n || id === 20n ? gain : null, takenCells: [9956], unassigned: [only], firstBusinessId: 13n });
    expect(planned[0]!.basisBusinessId).toBe(13n);
    const fallback = plan({ gainOf: (id) => id === 20n ? gain : null, takenCells: [9956], unassigned: [only], firstBusinessId: 13n });
    expect(fallback[0]!.basisBusinessId).toBe(20n);
  });

  test("다른 계정에서 받은 배수는 번호가 앞이어도 이 계정에서 이미 보인 배수를 가져가지 못한다", () => {
    const [first, last] = [turnOf(900n, IDS, NONE)[0]!, turnOf(900n, IDS, NONE).at(-1)!];
    const planned = plan({ own: everyone(9956), gainOf: () => gain, elsewhere: { [String(first)]: 9940 }, carried: { [String(last)]: 9940 } });
    expect(planned.find((entry) => entry.registeredBusinessId === last)).toMatchObject({ cell: 9940, reason: "carried" });
    expect(planned.find((entry) => entry.registeredBusinessId === first)!.cell).not.toBe(9940);
  });

  test("전에 받은 배수는 이어받고 이 계정 안에서 금액이 겹칠 때만 다음 값으로 간다", () => {
    const planned = plan({ businessIds: [11n, 12n, 13n], own: everyone(9956), carried: { 11: 9933, 12: 9933 }, gainOf: () => gain });
    const carried = planned.filter((entry) => entry.reason === "carried");
    expect(carried).toHaveLength(1);
    expect(carried[0]!.cell).toBe(9933);
    expect(new Set(planned.map((entry) => entry.cell)).size).toBe(3);
    expect(planned.filter((entry) => entry.reason === "next")).toHaveLength(2);
  });
});
