/**
 * @module 책임: 한 공고에서 값을 받는 사업장마다, 이미 나간 값과 겹치지 않는 배수 칸을 받은 순서대로 하나씩 고르는 규칙을 소유한다(ADR 0147, #1434).
 * 어느 계정의 사업장인지, 지역 목록을 어떻게 만드는지, 배정을 어디에 남기는지는 모른다.
 *
 * 한 계정 안에서만 나누는 규칙(`plan-value-split.ts`, ADR 0142)과 다음 값을 고르는 재료가 다르다. 그쪽은 형제 사업장의 회차를 쓰고, 여기서는 누가 먼저
 * 받았는지에 값이 흔들리지 않도록 지역 목록의 순서를 쓴다.
 */
import type { SplitReason } from "./plan-value-split";
import { widestGapCell } from "./split-gain";

/** 받은 순서로 값을 고르는 규칙의 판이다. 간격이나 찾는 순서를 바꾸면 올린다. 이미 준 값은 판이 바뀌어도 그대로다. */
export const NOTICE_SPLIT_RULE_VERSION = "notice-split-1";

/**
 * 이미 나간 값과 띄우는 칸 수(0.0001)다. 앞에서부터 이보다 멀리 떨어진 값을 찾고, 없으면 다음 간격으로 좁힌다. 가까운 값끼리는 같은 자리를 다투어 서로
 * 낙찰을 막는다. 지난 공고로 재면 10·20·30칸은 차이가 없고, 띄우지 않으면 고객이 10곳부터 이득이 줄었다(ADR 0147).
 */
const CLEARANCES = [20, 10, 5, 2, 0] as const;

export interface NoticeSplitBusiness {
  readonly registeredBusinessId: bigint;
  /** 이 사업장의 모델이 자기 기록으로 고른 칸이다. 전국 규칙의 값은 모두에게 같아 여기에 넣지 않는다. */
  readonly modelCell: number | null;
  /** 이 사업장이 이 공고에서 전에 받은 칸이다. 기초금액이 정정돼 금액을 다시 만들 때 쓴다. */
  readonly carriedCell: number | null;
}

export interface NoticeSplitInput {
  /** 값을 받을 사업장이다. 앞에 있을수록 먼저 받는다. */
  readonly waiting: readonly NoticeSplitBusiness[];
  /** 이 공고에서 이미 나간 칸 전부다. 기초금액이 정정되기 전에 받고 아직 다시 누르지 않은 사업장의 칸도 든다. */
  readonly takenCells: readonly number[];
  /** 이 공고 지역의 목록이다. 앞에 있을수록 먼저 준다. */
  readonly listCells: readonly number[];
  /** 칸을 원 단위로 올린 금액이다. 겹침은 칸이 아니라 이 금액으로 판정한다. */
  readonly amountOf: (cell: number) => string;
}

export interface PlannedNoticeSplit {
  readonly registeredBusinessId: bigint;
  readonly cell: number;
  readonly reason: SplitReason;
}

/**
 * 받을 사업장마다 칸을 하나씩 정한다. 모든 사업장이 값을 받는다. 순서가 결정이다.
 * 1. 이 공고에서 전에 받은 칸이 있으면 그대로 돌려준다. 새 금액이 다른 사업장과 겹칠 때만 아래로 간다. 새로 받는 사업장보다 먼저 정한다 — 뒤에 정하면 새
 *    사업장이 그 칸을 가져갈 수 있다.
 * 2. 자기 모델의 칸이 이미 나간 칸과 넉넉히 떨어져 있으면 그 칸이다.
 * 3. 지역 목록에서 이미 나간 칸과 떨어진 가장 앞의 칸이다. 간격을 좁혀 가며 찾는다.
 * 4. 목록을 다 썼으면 자기 모델의 칸, 그다음 이미 나간 칸 사이 가장 넓은 틈의 가운데다.
 */
export function planNoticeSplit(input: NoticeSplitInput): readonly PlannedNoticeSplit[] {
  const taken = [...input.takenCells];
  const amounts = new Set(taken.map(input.amountOf));
  const blocked = (cell: number) => amounts.has(input.amountOf(cell));
  const clearBy = (cell: number, clearance: number) => !blocked(cell) && taken.every((other) => Math.abs(cell - other) > clearance);
  const planned = new Map<bigint, PlannedNoticeSplit>();
  const give = ({ registeredBusinessId }: NoticeSplitBusiness, cell: number, reason: SplitReason) => {
    taken.push(cell);
    amounts.add(input.amountOf(cell));
    planned.set(registeredBusinessId, { registeredBusinessId, cell, reason });
  };
  for (const business of input.waiting) {
    if (business.carriedCell !== null && !blocked(business.carriedCell)) give(business, business.carriedCell, "carried");
  }
  for (const business of input.waiting) {
    if (planned.has(business.registeredBusinessId)) continue;
    const { modelCell } = business;
    if (modelCell !== null && clearBy(modelCell, CLEARANCES[0])) {
      give(business, modelCell, "own");
      continue;
    }
    const listed = firstClear(input.listCells, clearBy);
    if (listed !== null) {
      give(business, listed, "next");
      continue;
    }
    if (modelCell !== null && !blocked(modelCell)) {
      give(business, modelCell, "own");
      continue;
    }
    const gap = widestGapCell(taken, blocked);
    if (gap !== null) give(business, gap, "next");
  }
  return input.waiting.flatMap((business) => planned.get(business.registeredBusinessId) ?? []);
}

function firstClear(cells: readonly number[], clearBy: (cell: number, clearance: number) => boolean): number | null {
  for (const clearance of CLEARANCES) {
    const cell = cells.find((candidate) => clearBy(candidate, clearance));
    if (cell !== undefined) return cell;
  }
  return null;
}
