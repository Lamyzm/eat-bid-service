/**
 * @module 책임: 차례가 정해진 사업장마다 어느 배수 칸을 받을지 정하는 순수 규칙을 소유한다(ADR 0148 결정 6). 차례와 읽기·쓰기는 모른다.
 */

/**
 * 번호표 규칙의 버전이다. 번호를 나눠 받는 사업장의 범위, 차례, 목록에서 고르는 방법, 횟수를 세는 방법을 바꾸면 올린다. 이미 저장한 번호는 버전이 바뀌어도
 * 그대로다. `split-3`은 공고가 자리에 열린 모든 고객 계정의 사업장이 한 번호표를 나눠 받는다(ADR 0156).
 */
export const TICKET_RULE_VERSION = "split-3";

/**
 * 번호로 정한 값의 계산 판이다. 첫 칸이 아닌 값에는 규칙 버전을 붙인다. 모형이 그 업체에 직접 고른 값이나 전국 규칙 1순위와 섞어 세지 않게 하려는 것이다.
 */
export function ticketMethodVersion(version: string, reason: SplitReason): string {
  return reason === "own" ? version : `${version}+${TICKET_RULE_VERSION}`;
}

/** 첫 칸이 아닌 번호로 낸 값의 판인가. 화면 장부에서 계정 전체에 보인 전국 규칙 값과 사업장 하나가 받은 번호를 구분한다. */
export function isSplitMethodVersion(methodVersion: string): boolean {
  return methodVersion.includes("+split-");
}

/**
 * 값을 정한 까닭이다. `own`은 목록의 첫 칸을 그 목록의 주인이 받은 것, `next`는 이미 나간 값을 비켜 고른 값, `carried`는 이 공고에서 전에 받은 배수를
 * 기초금액이 정정된 뒤에도 이어받은 것이다.
 */
export type SplitReason = "own" | "next" | "carried";

/** 목록을 다 쓴 뒤 빈 곳을 찾는 칸 범위 `[from, to]`다. 값 목록을 만드는 격자와 같다. */
const SPLIT_CELLS = { from: 9800, to: 10200 } as const;

/** 이미 나간 값 사이에 끼울 곳이 없을 때 바깥으로 넓혀 갈 간격이다. 전국 규칙 배수의 눈금(0.0005)과 같다. */
const OUTWARD_STEP = 5;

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
  /** 쓸 수 있는 값 목록이 없을 때의 전국 규칙 순위다. */
  | { readonly kind: "rule"; readonly cells: readonly number[] };

export interface PlannedTicket {
  readonly businessNumber: string;
  readonly cell: number;
  readonly reason: SplitReason;
}

/**
 * 순서가 결정이다.
 * 1. 고정된 배수가 먼저 자리를 잡는다. 정정된 기초금액에서 올림 때문에 다른 번호와 금액이 같아졌을 때만 새로 고른다.
 * 2. 나머지는 차례대로 목록에서 금액이 겹치지 않는 첫 칸을 받는다. 첫 사업장은 그래서 자기 K2를 받는다.
 * 3. 목록을 다 쓰면 이미 나간 값들 사이의 가장 넓은 빈 곳이다.
 *
 * 겹침은 배수가 아니라 원 단위로 올린 금액으로 본다. `source`가 null이거나 비어 있으면 고정된 배수만 돌려준다 — 줄 값이 없는 공고에 값을 만들지 않는다.
 */
export function planTickets(input: {
  readonly seats: readonly TicketSeat[];
  readonly source: TicketSource | null;
  /** 이 공고에서 이미 준 칸이다. 자리에서 빠진 사업장이 받은 배수도 든다. 금액이 겹치면 저장할 수 없다. */
  readonly takenCells: readonly number[];
  /** 새로 고를 때만 비켜 갈 칸이다. 번호를 주기 전에 보인 배수가 든다. 이미 고정된 배수는 이 칸 때문에 바뀌지 않는다. */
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

/** 이미 나간 값 사이 가장 넓은 틈의 가운데다. 끼울 틈이 없으면 맨 위 값 바깥, 그다음 맨 아래 값 바깥으로 나간다. 서로 다른 금액을 주는 것만 보장한다. */
function widestGapCell(taken: readonly number[], blocked: (cell: number) => boolean): number | null {
  const sorted = [...new Set(taken)].sort((left, right) => left - right);
  const middles = sorted.slice(1)
    .map((high, index) => ({ width: high - sorted[index]!, cell: Math.floor((sorted[index]! + high) / 2) }))
    .filter((gap) => gap.width >= 2)
    .sort((left, right) => right.width - left.width || left.cell - right.cell);
  const top = sorted.at(-1) ?? 10000;
  const bottom = sorted[0] ?? 10000;
  const outward: number[] = [];
  for (let cell = top + OUTWARD_STEP; cell <= SPLIT_CELLS.to; cell += OUTWARD_STEP) outward.push(cell);
  for (let cell = bottom - OUTWARD_STEP; cell >= SPLIT_CELLS.from; cell -= OUTWARD_STEP) outward.push(cell);
  return [...middles.map((gap) => gap.cell), ...outward].find((cell) => !blocked(cell)) ?? null;
}
