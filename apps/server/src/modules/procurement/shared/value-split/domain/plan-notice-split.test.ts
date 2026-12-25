import { describe, expect, test } from "bun:test";

import { planNoticeSplit, type NoticeSplitBusiness, type NoticeSplitInput } from "./plan-notice-split";
import { SPLIT_CELLS } from "./split-gain";

const LIST = [9990, 9950, 10030, 9970, 10010, 9930];

function business(id: bigint, given: Partial<NoticeSplitBusiness> = {}): NoticeSplitBusiness {
  return { registeredBusinessId: id, modelCell: null, carriedCell: null, ...given };
}

/** 칸마다 금액이 다른 큰 공고다. 금액 겹침은 시험마다 따로 만든다. */
function plan(input: Partial<NoticeSplitInput> & Pick<NoticeSplitInput, "waiting">) {
  return planNoticeSplit({ takenCells: [], listCells: LIST, amountOf: String, ...input });
}

describe("공고 하나에서 받은 순서대로 값 고르기", () => {
  test("아무도 받지 않았으면 자기 모델의 값을 준다", () => {
    expect(plan({ waiting: [business(1n, { modelCell: 9962 })] })).toEqual([{ registeredBusinessId: 1n, cell: 9962, reason: "own" }]);
  });

  test("자기 모델의 값이 없으면 지역 목록의 첫 값을 준다", () => {
    expect(plan({ waiting: [business(1n)] })).toEqual([{ registeredBusinessId: 1n, cell: 9990, reason: "next" }]);
  });

  test("자기 값에서 20칸 안에 나간 값이 있으면 목록에서 20칸 넘게 떨어진 앞 값을 준다", () => {
    expect(plan({ waiting: [business(2n, { modelCell: 9970 })], takenCells: [9990] })).toEqual([{ registeredBusinessId: 2n, cell: 9950, reason: "next" }]);
    expect(plan({ waiting: [business(2n, { modelCell: 9969 })], takenCells: [9990] })).toEqual([{ registeredBusinessId: 2n, cell: 9969, reason: "own" }]);
  });

  test("함께 받는 사업장은 앞에 있는 쪽부터 받는다", () => {
    expect(plan({ waiting: [business(3n, { modelCell: 9990 }), business(1n, { modelCell: 9990 }), business(2n)] })).toEqual([
      { registeredBusinessId: 3n, cell: 9990, reason: "own" },
      { registeredBusinessId: 1n, cell: 9950, reason: "next" },
      { registeredBusinessId: 2n, cell: 10030, reason: "next" },
    ]);
  });

  test("넉넉히 떨어진 값이 목록에 없으면 간격을 좁혀 찾는다", () => {
    expect(plan({ waiting: [business(9n)], takenCells: [9990, 9950, 10030] })).toEqual([{ registeredBusinessId: 9n, cell: 9970, reason: "next" }]);
  });

  test("전에 받은 칸은 새로 받는 사업장보다 먼저 돌려준다", () => {
    expect(plan({ waiting: [business(1n), business(2n, { carriedCell: 9990 })] })).toEqual([
      { registeredBusinessId: 1n, cell: 9950, reason: "next" },
      { registeredBusinessId: 2n, cell: 9990, reason: "carried" },
    ]);
  });

  test("칸이 달라도 원 단위로 올린 금액이 같으면 겹친 값으로 본다", () => {
    const amountOf = (cell: number) => String(Math.ceil(cell / 100));
    const [first, second] = plan({ waiting: [business(1n), business(2n, { modelCell: 9930 })], listCells: [9990, 9950, 10030], amountOf });
    expect([first!.cell, second!.cell]).toEqual([9990, 10030]);
  });

  test("목록보다 많은 사업장이 받아도 모두 서로 다른 값을 받는다", () => {
    const waiting = Array.from({ length: 60 }, (_, index) => business(BigInt(index + 1), { modelCell: index % 3 === 0 ? 9985 : null }));
    const cells = plan({ waiting }).map((entry) => entry.cell);
    expect(cells).toHaveLength(60);
    expect(new Set(cells).size).toBe(60);
    expect(cells.every((cell) => cell >= SPLIT_CELLS.from && cell <= SPLIT_CELLS.to)).toBe(true);
  });

  test("지역 목록이 비어도 값을 준다", () => {
    const cells = plan({ waiting: [business(1n), business(2n, { modelCell: 9960 }), business(3n)], listCells: [] }).map((entry) => entry.cell);
    expect(cells).toHaveLength(3);
    expect(new Set(cells).size).toBe(3);
  });

  test("한 번에 받으나 하나씩 받으나 받는 값이 같다", () => {
    const businesses = [business(1n, { modelCell: 9990 }), business(2n, { modelCell: 9985 }), business(3n), business(4n, { modelCell: 9900 })];
    const taken: number[] = [];
    const oneByOne = businesses.flatMap((waiting) => {
      const given = plan({ waiting: [waiting], takenCells: taken });
      taken.push(...given.map((entry) => entry.cell));
      return given;
    });
    expect(plan({ waiting: businesses })).toEqual(oneByOne);
  });
});
