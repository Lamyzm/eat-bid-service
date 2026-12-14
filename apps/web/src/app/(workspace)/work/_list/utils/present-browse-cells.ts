/**
 * @module 책임: 운영자가 업체 하나를 둘러볼 때(#251) 응답의 이번 달 맞춤 칸을 그 업체 하나의 사업장 값 칸(`BidBoardValueCell`)으로 옮긴다.
 *
 * 둘러보기 응답은 사업장 값 칸을 싣지 않는다(`business-cells`는 사업장 지역 기준에서만 뜻이 있다). 그래서 맞춤 칸의 한 장 값을 그대로 옮기고
 * 다시 계산하지 않는다. 맞춤을 못 낸 줄은 기다리면 오는 값(`not-computed`), 하한 88% 공고는 값을 내지 않는 공고(`not-offered`)다.
 */
import type { BidBoardRowWire, BidBoardValueCellWire } from '@eatbid/contracts/api/v1/me';

export const BROWSE_BUSINESS_ID = '1';

function cellOf(row: BidBoardRowWire): BidBoardValueCellWire {
  if (row.floorRate?.value === '88.000') return { state: 'not-offered' };
  if (row.market?.state !== 'applicable') return { state: 'not-computed' };
  return {
    state: 'value',
    method: 'market-pick',
    position: {
      amount: row.market.single.amount,
      baseRelativeRate: row.market.single.baseRelativeRate
    },
    nationalReason: null
  };
}

export function withBrowseCells(rows: readonly BidBoardRowWire[]): readonly BidBoardRowWire[] {
  return rows.map((row) => ({
    ...row,
    businessCells: [{ registeredBusinessId: BROWSE_BUSINESS_ID, cell: cellOf(row) }]
  }));
}
