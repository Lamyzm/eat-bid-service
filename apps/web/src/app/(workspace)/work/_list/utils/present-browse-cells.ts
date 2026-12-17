/**
 * @module 책임: 운영자가 업체 하나를 둘러볼 때(#251) 서버가 고른 그 업체의 값 칸(`firmCell`)을 업체 하나짜리 사업장 값 칸(`BidBoardValueCell`)으로
 * 옮긴다.
 *
 * 값을 고르지 않는다. 서버가 고객 사업장 칸과 같은 판정으로 고른 칸을 그대로 옮긴다(#963) — 여기서 이번 달 맞춤(`market`)이나 학습 칸을
 * 골라 그리면 운영자가 고객이 받지 않은 값을 본다(2026-12-15 청솔푸드 K2 88.587% vs B0 89.217%). 칸이 없는 응답(옛 server)은 기다리면 오는
 * 값(`not-computed`)이다 — 값을 지어내지 않는다.
 */
import type { BidBoardRowWire, BidBoardValueCellWire } from '@eatbid/contracts/api/v1/me';

export const BROWSE_BUSINESS_ID = '1';

function cellOf(row: BidBoardRowWire): BidBoardValueCellWire {
  return row.firmCell ?? { state: 'not-computed' };
}

export function withBrowseCells(rows: readonly BidBoardRowWire[]): readonly BidBoardRowWire[] {
  return rows.map((row) => ({
    ...row,
    businessCells: [{ registeredBusinessId: BROWSE_BUSINESS_ID, cell: cellOf(row) }]
  }));
}
