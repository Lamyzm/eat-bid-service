import { describe, expect, test } from "bun:test";

import { planTickets, type TicketSeat, type TicketSource } from "./plan-tickets";

const [GANA, NARAE, DAON] = ["9100000001", "9100000002", "9100000003"];
const list: TicketSource = { kind: "list", ownerNumber: GANA, cells: [9956, 9971, 9940, 9988] };
const seat = (businessNumber: string, fixedCell: number | null = null): TicketSeat => ({ businessNumber, fixedCell });
/** 칸마다 금액이 다른 공고다. */
const distinct = (cell: number) => String(cell);
/** 기초금액이 작아 이웃한 열 칸이 같은 금액으로 올라가는 공고다. */
const coarse = (cell: number) => String(Math.ceil(cell / 10));

describe("차례마다 받는 값", () => {
  test("첫 사업장은 자기 K2를, 다음 사업장은 같은 목록의 다음 값을 받는다", () => {
    expect(planTickets({ seats: [seat(GANA), seat(NARAE), seat(DAON)], source: list, takenCells: [], amountOf: distinct })).toEqual([
      { businessNumber: GANA, cell: 9956, reason: "own" },
      { businessNumber: NARAE, cell: 9971, reason: "next" },
      { businessNumber: DAON, cell: 9940, reason: "next" },
    ]);
  });

  test("배수가 달라도 원 단위 금액이 같으면 그 칸을 건너뛴다", () => {
    const source: TicketSource = { ...list, cells: [9956, 9958, 9971] };
    expect(planTickets({ seats: [seat(GANA), seat(NARAE)], source, takenCells: [], amountOf: coarse }).map((ticket) => ticket.cell)).toEqual([9956, 9971]);
  });

  test("목록을 다 쓰면 이미 나간 값들 사이의 가장 넓은 빈 곳을 받는다", () => {
    const seats = [seat(GANA), seat(NARAE), seat(DAON)];
    expect(planTickets({ seats, source: { ...list, cells: [9900, 9960] }, takenCells: [], amountOf: distinct }).map((ticket) => ticket.cell)).toEqual([9900, 9960, 9930]);
  });

  test("이미 받은 배수는 목록이 바뀌어도 그대로이고, 새 금액에서 앞 번호와 겹칠 때만 새로 고른다", () => {
    const seats = [seat(GANA, 9956), seat(NARAE, 9958), seat(DAON)];
    expect(planTickets({ seats, source: { ...list, cells: [9912, 9971] }, takenCells: [], amountOf: distinct })).toEqual([
      { businessNumber: GANA, cell: 9956, reason: "carried" },
      { businessNumber: NARAE, cell: 9958, reason: "carried" },
      { businessNumber: DAON, cell: 9912, reason: "next" },
    ]);
    expect(planTickets({ seats: seats.slice(0, 2), source: { ...list, cells: [9912, 9971] }, takenCells: [], amountOf: coarse })).toEqual([
      { businessNumber: GANA, cell: 9956, reason: "carried" },
      { businessNumber: NARAE, cell: 9912, reason: "next" },
    ]);
  });

  test("빠진 사업장이 받은 칸은 다시 주지 않고, 줄 목록이 없으면 받은 배수만 돌려준다", () => {
    expect(planTickets({ seats: [seat(NARAE)], source: list, takenCells: [9956], amountOf: distinct })).toEqual([{ businessNumber: NARAE, cell: 9971, reason: "next" }]);
    expect(planTickets({ seats: [seat(GANA, 9956), seat(NARAE)], source: null, takenCells: [], amountOf: distinct })).toEqual([{ businessNumber: GANA, cell: 9956, reason: "carried" }]);
  });

  test("다른 묶음에서 나간 칸은 새로 고를 때만 비켜 가고, 이미 받은 배수는 그 칸과 같아도 바꾸지 않는다", () => {
    expect(planTickets({ seats: [seat(GANA, 9956), seat(NARAE)], source: list, takenCells: [], avoidCells: [9956, 9971], amountOf: distinct })).toEqual([
      { businessNumber: GANA, cell: 9956, reason: "carried" },
      { businessNumber: NARAE, cell: 9940, reason: "next" },
    ]);
  });

  test("전국 규칙은 순위대로 주고 첫 순위만 원래 받을 값이다", () => {
    expect(planTickets({ seats: [seat(NARAE), seat(DAON)], source: { kind: "rule", cells: [9970, 9950] }, takenCells: [], amountOf: distinct })).toEqual([
      { businessNumber: NARAE, cell: 9970, reason: "own" }, { businessNumber: DAON, cell: 9950, reason: "next" },
    ]);
  });
});
