import { describe, expect, test } from 'bun:test';

import type { BidBoardRowWire, BusinessValueWire } from '@eatbid/contracts/api/v1/me';

import { board, notices90 } from '@/app/(workspace)/work/__fixtures__/bid-board';
import { presentWorkBoard, type BoardResponse } from './work-board';

const value = (
  percent: string,
  method: 'learned' | 'market-pick' | 'national-rule' = 'market-pick'
): BusinessValueWire => ({
  state: 'value',
  method,
  position: {
    amount: { amount: '8960400.00', currency: 'KRW' },
    baseRelativeRate: { value: percent, unit: 'percentage-points' }
  }
});
const cells = (row: BidBoardRowWire, ...values: BusinessValueWire[]): BidBoardRowWire => ({
  ...row,
  businessValues: values.map((entry, index) => ({
    registeredBusinessId: String(index + 1),
    value: entry
  }))
});
const businesses = [
  { businessId: '1', supplierLabel: '오뚜기축산' },
  { businessId: '2', supplierLabel: '신성유통' }
];
const view = (rows: readonly BidBoardRowWire[]) =>
  presentWorkBoard({ ...board, rows } as BoardResponse, businesses);

describe('넣을 공고의 사업장 값 칸(#533)', () => {
  test('이용권이 없으면 판을 세우지 않고 공고 칸마다 이용권 없음이라 말한다', () => {
    const rows = notices90
      .slice(0, 2)
      .map((row) => cells(row, { state: 'no-pass' }, { state: 'no-pass' }));
    const shown = view(rows);
    expect(shown.month90).toEqual([]);
    const values = shown.days.flatMap((day) => day.groups90.flatMap((group) => group.values));
    expect(values.map((entry) => entry.reason)).toEqual(['이용권 없음', '이용권 없음']);
  });

  test('공고마다 같은 맞춤 값이면 이달 값 판 하나로 싣고, 학습 값처럼 공고마다 다르면 공고 칸으로 싣는다', () => {
    const same = notices90.slice(0, 2).map((row) => cells(row, value('89.9010'), value('89.7020')));
    expect(view(same).month90.map((entry) => [entry.name, entry.value])).toEqual([
      ['오뚜기축산', '89.901'],
      ['신성유통', '89.702']
    ]);
    const learned = [
      cells(notices90[0]!, value('89.6040', 'learned'), value('89.7020')),
      cells(notices90[1]!, value('89.6110', 'learned'), value('89.7020'))
    ];
    expect(view(learned).month90).toEqual([]);
    // 학습 값을 받는 공고가 하나뿐이어도 판으로 올리지 않는다 — 그 값은 그 공고의 값이다.
    expect(view([learned[0]!]).month90).toEqual([]);
  });

  test('사업장 id로 칸을 짝지어 화면 목록과 응답 순서가 달라도 남의 값을 그리지 않는다', () => {
    const row = cells(notices90[0]!, value('89.9010'), value('89.7020'));
    const swapped = { ...row, businessValues: [...row.businessValues!].reverse() };
    expect(view([swapped]).month90.map((entry) => [entry.name, entry.value])).toEqual([
      ['오뚜기축산', '89.901'],
      ['신성유통', '89.702']
    ]);
  });
});
