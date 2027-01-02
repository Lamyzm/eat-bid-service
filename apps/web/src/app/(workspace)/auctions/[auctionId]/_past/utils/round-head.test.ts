import { describe, expect, test } from 'bun:test';

import type { Round } from '@/app/(workspace)/auctions/[auctionId]/_utils/round';

import { columnNames, headOf, spansYears } from './round-head';

const rounds = ['2025-12-01', '2026-01-05', '2026-02-02'].map(
  (day, index) =>
    ({
      auctionId: String(index),
      openedAt: `${day}T02:00:00Z`,
      items: [],
      win: null
    }) as unknown as Round
);
const headsOf = (openId: string) =>
  rounds.map((_, index) => headOf(rounds, index, { compare: false, items: false, openId }));

describe('접힌 그림의 열 이름', () => {
  const columnOn = (auctionId: string, month: number, day: string, note: string | null = null) => ({
    round: { auctionId, month, openedAt: `2026-${month}-${day}T02:00:00Z` } as Round,
    note
  });
  const shown = [columnOn('a', 11, '03'), columnOn('b', 12, '01'), columnOn('c', 12, '31')];

  test('같은 달이 두 번 서면 그 둘만 날짜로 부른다', () => {
    expect(columnNames(shown, '목록에 없는 공고')).toEqual(['11월', '12.1', '12.31']);
  });

  test('연 공고는 `이 공고`라고 부르고 같은 달로 세지 않는다', () => {
    expect(columnNames(shown, 'c')).toEqual(['11월', '12월', '이 공고']);
  });

  test('하한율 표지는 이름 뒤에 붙고, 표지가 나란히 서면 짧게 달로 부른다', () => {
    const [nov, dec] = shown;
    const last = columnOn('c', 12, '31', '88%');
    expect(columnNames([nov!, dec!, last], '')).toEqual(['11월', '12.1', '12.31 88%']);
    expect(columnNames([nov!, columnOn('b', 12, '01', '88%'), last], '')).toEqual([
      '11월',
      '12월 88%',
      '12월 88%'
    ]);
    const open = columnOn('d', 12, '31', '88%');
    expect(columnNames([dec!, last, open], 'd')).toEqual(['12.1', '12.31 88%', '이 공고']);
  });
});

describe('두 해가 선 접힌 그림의 열 이름', () => {
  const columnOf = (auctionId: string, day: string) => ({
    round: {
      auctionId,
      month: Number(day.slice(5, 7)),
      openedAt: `${day}T02:00:00Z`
    } as Round,
    note: null
  });

  test('다른 해의 같은 달은 두 번으로 세지 않고, 해가 바뀌는 자리에 해를 적는다', () => {
    const columns = [
      columnOf('a', '2025-08-25'),
      columnOf('b', '2025-11-03'),
      columnOf('c', '2026-08-24'),
      columnOf('d', '2026-09-01')
    ];
    expect(columnNames(columns, '')).toEqual(['25년 8월', '11월', '26년 8월', '9월']);
  });

  test('연 공고는 해가 바뀌는 자리를 세지 않고, 같은 해의 같은 달은 날짜로 부른다', () => {
    const columns = [
      columnOf('a', '2025-12-01'),
      columnOf('b', '2026-01-05'),
      columnOf('c', '2026-01-26'),
      columnOf('open', '2026-02-02')
    ];
    expect(columnNames(columns, 'open')).toEqual(['25년 12월', '26.1.5', '1.26', '이 공고']);
  });
});

describe('지난 낙찰의 머리', () => {
  test('해는 바뀌는 자리에만 적는다', () => {
    expect(headsOf('9').map((head) => head?.year)).toEqual(['25년', '26년', null]);
  });

  test('지금 연 공고가 그해의 첫 공고면 해를 날짜에 붙인다', () => {
    const heads = headsOf('1');
    expect(heads.map((head) => head?.open)).toEqual([false, true, false]);
    expect(heads.map((head) => head?.year)).toEqual(['25년', null, null]);
    expect(heads.map((head) => head?.day)).toEqual(['12.1', '26.1.5', '2.2']);
  });

  test('여러 해가 섞였는지는 한국 날짜로 본다', () => {
    expect(spansYears(rounds)).toBe(true);
    expect(spansYears(rounds.slice(1))).toBe(false);
  });
});
