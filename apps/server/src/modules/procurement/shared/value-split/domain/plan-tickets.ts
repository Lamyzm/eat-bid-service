/**
 * @module 책임: 차례가 정해진 사업장마다 어느 배수 칸을 받을지 정하는 순수 규칙 `split-2`를 소유한다(ADR 0148 결정 6). 차례와 읽기·쓰기는 모른다.
 */
import { widestGapCell } from "./split-gain";
import type { SplitReason } from "./plan-value-split";

/** 번호표 규칙의 버전이다. 차례, 목록에서 고르는 방법, 횟수를 세는 방법을 바꾸면 올린다. 이미 저장한 번호는 버전이 바뀌어도 그대로다. */
export const TICKET_RULE_VERSION = "split-2";

/** 값을 받을 자리 하나다. 받은 차례대로 넘긴다. */
export interface TicketSeat {
  readonly businessNumber: string;
  /** 고정된 배수다. 아직 고정하지 않았거나 새로 주는 번호면 null이고, 이때 `source`에서 고른다. */
  readonly fixedCell: number | null;
}

/** 값을 고를 목록이다. */
export type TicketSource =
  /** 첫 사업장의 K2로 만든 목록이다. 첫 칸은 그 업체의 K2다. `ownerNumber`는 목록을 낸 사업장이다. */
  | { readonly kind: "list"; readonly cells: readonly number[]; readonly ownerNumber: string }
  /** 묶음에 K2가 있는 사업장이 없을 때의 전국 규칙 순위다. */
  | { readonly kind: "rule"; readonly cells: readonly number[] };

export interface PlannedTicket {
  readonly businessNumber: string;
  readonly cell: number;
  readonly reason: SplitReason;
}

/**
 * 순서가 결정이다.
 * 1. 고정된 배수가 먼저 자리를 잡는다. 정정된 기초금액에서 올림 때문에 같은 묶음의 번호와 금액이 같아졌을 때만 새로 고른다.
 * 2. 나머지는 차례대로 목록에서 금액이 겹치지 않는 첫 칸을 받는다. 첫 사업장은 그래서 자기 K2를 받는다.
 * 3. 목록을 다 쓰면 이미 나간 값들 사이의 가장 넓은 빈 곳이다.
 *
 * 겹침은 배수가 아니라 원 단위로 올린 금액으로 본다. `source`가 null이거나 비어 있으면 고정된 배수만 돌려준다 — 줄 값이 없는 공고에 값을 만들지 않는다.
 */
export function planTickets(input: {
  readonly seats: readonly TicketSeat[];
  readonly source: TicketSource | null;
  /** 이 묶음이 이 공고에서 이미 준 칸이다. 빠진 사업장이 받은 배수도 든다. 금액이 겹치면 저장할 수 없다. */
  readonly takenCells: readonly number[];
  /** 새로 고를 때만 비켜 갈 칸이다. 다른 묶음에서 받은 배수와 켜기 전에 보인 배수가 든다. 이미 고정된 배수는 이 칸 때문에 바뀌지 않는다. */
  readonly avoidCells?: readonly number[];
  readonly amountOf: (cell: number) => string;
}): readonly PlannedTicket[] {
  const { seats, source, amountOf } = input;
  const taken = [...input.takenCells];
  const amounts = new Set(taken.map(amountOf));
  const blocked = (cell: number) => amounts.has(amountOf(cell));
  const planned = new Map<string, PlannedTicket>();
  const give = (seat: TicketSeat, cell: number, reason: SplitReason) => {
    taken.push(cell);
    amounts.add(amountOf(cell));
    planned.set(seat.businessNumber, { businessNumber: seat.businessNumber, cell, reason });
  };
  for (const seat of seats) {
    if (seat.fixedCell !== null && !blocked(seat.fixedCell)) give(seat, seat.fixedCell, "carried");
  }
  for (const cell of input.avoidCells ?? []) {
    taken.push(cell);
    amounts.add(amountOf(cell));
  }
  if (source !== null && source.cells.length > 0) {
    for (const seat of seats) {
      if (planned.has(seat.businessNumber)) continue;
      const cell = source.cells.find((candidate) => !blocked(candidate)) ?? widestGapCell(taken, blocked);
      if (cell === null) continue;
      const first = cell === source.cells[0] && (source.kind === "rule" || source.ownerNumber === seat.businessNumber);
      give(seat, cell, first ? "own" : "next");
    }
  }
  return seats.flatMap((seat) => planned.get(seat.businessNumber) ?? []);
}
