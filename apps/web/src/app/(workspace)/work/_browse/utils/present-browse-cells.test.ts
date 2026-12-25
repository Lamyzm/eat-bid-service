import { describe, expect, test } from 'bun:test';

import type { BidBoardRowWire } from '@eatbid/contracts/api/v1/me';

import { WORK_ROWS } from '@/app/(workspace)/work/__fixtures__/work-board';
import { BROWSE_BUSINESS_ID, withBrowseCells } from './present-browse-cells';

const learned = {
  state: 'value',
  method: 'learned',
  position: {
    amount: { amount: '8858700.00', currency: 'KRW' },
    baseRelativeRate: { value: '88.5870', unit: 'percentage-points' }
  },
  nationalReason: null
} as const;

/** 서버의 이번 달 맞춤 칸이다. 둘러보기가 이 값을 옮겨 그리면 고객과 다른 값이 보인다(#963). */
const market = {
  state: 'applicable',
  single: {
    amount: { amount: '8921700.00', currency: 'KRW' },
    baseRelativeRate: { value: '89.2170', unit: 'percentage-points' }
  }
} as unknown as BidBoardRowWire['market'];

function browseRow(extra: Partial<BidBoardRowWire>): BidBoardRowWire {
  const { businessCells: _cells, ...base } = WORK_ROWS[0]!;
  return { ...base, market, ...extra };
}

describe('운영자 둘러보기 값 칸(#963)', () => {
  test('서버가 고른 업체 칸을 그대로 옮긴다 — 이번 달 맞춤이 있어도 고객이 받는 학습 값을 그린다', () => {
    const [row] = withBrowseCells([browseRow({ firmCell: learned })]);
    expect(row?.businessCells).toEqual([
      { registeredBusinessId: BROWSE_BUSINESS_ID, cell: learned }
    ]);
  });

  test('업체 칸이 없는 응답(옛 server)은 맞춤 값을 지어 그리지 않고 계산 전으로 둔다', () => {
    const [row] = withBrowseCells([browseRow({})]);
    expect(row?.businessCells).toEqual([
      { registeredBusinessId: BROWSE_BUSINESS_ID, cell: { state: 'not-computed' } }
    ]);
  });
});
