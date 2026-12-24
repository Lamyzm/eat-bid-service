import { describe, expect, test } from 'bun:test';
import type { NoticeValueRowWire } from '@eatbid/contracts/api/v1/me';

import { presentCardValues, presentValueCell, shownPercents } from './present-values';

type Cell = NoticeValueRowWire['businesses'][number]['cell'];

const value = (rate: string, amount: string, method = 'k2') =>
  ({
    state: 'value',
    method,
    position: { baseRelativeRate: { value: rate }, amount: { amount, currency: 'KRW' } }
  }) as unknown as Cell;
const absent = (state: string) => ({ state }) as unknown as Cell;
const row = (cells: readonly Cell[], national: Cell = absent('not-computed')) =>
  ({
    auctionId: '1',
    national,
    businesses: cells.map((cell, index) => ({ businessId: String(index + 1), cell }))
  }) as unknown as NoticeValueRowWire;
const nameOf = (id: string) => `${id}번`;

describe('표의 값 칸(present-values)', () => {
  test('사업장마다 같으면 값과 금액, 다르면 낮은 값과 높은 값이다', () => {
    const same = value('90.0120', '1000.0000');
    expect(presentValueCell(row([same, same]))).toEqual({
      kind: 'value',
      percent: '90.012%',
      amount: '1,000원',
      national: false
    });
    expect(presentValueCell(row([value('90.1000', '2000'), value('89.9000', '1000')]))).toEqual({
      kind: 'range',
      low: '89.900%',
      high: '90.100%'
    });
  });

  test('값이 없는 까닭을 섞지 않는다', () => {
    for (const reason of ['floor-rate-excluded', 'no-pass', 'not-computed', 'not-offered'] as const)
      expect(presentValueCell(row([absent(reason)]))).toEqual({ kind: 'absent', reason });
  });

  test('사업장이 없는 계정은 전국 값이다', () => {
    expect(presentValueCell(row([], value('90.0120', '1000')))).toMatchObject({ national: true });
  });
});

describe('카드의 값 묶음(present-values)', () => {
  test('같은 값을 받은 사업장을 묶고, 못 받은 사업장은 까닭과 함께 남긴다', () => {
    const shared = value('90.0120', '1000');
    const card = presentCardValues(
      row([shared, value('89.9000', '900', 'national-rule'), shared, absent('no-pass')]),
      nameOf
    );
    expect(card).toEqual({
      kind: 'values',
      groups: [
        { percent: '89.900%', amount: '900원', national: true, businesses: ['2번'] },
        { percent: '90.012%', amount: '1,000원', national: false, businesses: ['1번', '3번'] }
      ],
      sameFor: null,
      without: [{ name: '4번', reason: 'no-pass' }]
    });
  });

  test('모두 같은 값이면 몇 곳이 같은지 안다', () => {
    const shared = value('90.0120', '1000');
    expect(presentCardValues(row([shared, shared, shared]), nameOf)).toMatchObject({ sameFor: 3 });
  });

  test('가려진 값은 그림에 넘기지 않는다', () => {
    expect(shownPercents(row([absent('no-pass')]))).toEqual([]);
  });
});
