/**
 * @module 책임: 휴대폰에서 맨 위 파란 칸이 설 높이를 사업장 수와 단계로 정한다. 판의 칸은 내용으로 높이를 늘리지 않으므로, 자료를 읽은 서버가 첫 그림부터 맞는 높이를 준다.
 * 사업장 칸의 줄 높이는 `business-cells.css`와 같다.
 */
import type { PhoneSize } from '@/shared/ui/expand-board/board-layout';

import type { AuctionStage } from './stage';

/** 안쪽 여백, 첫 자리, 가름선이다. */
const LEAD = 8.25;
const VALUE = 9.375;
const PLOT = 10.125;
const STEPS = 6.125;
const CELLS_HEAD = 3.25;
const FEW = 5;
const MOST = 10;
const FEW_CELLS = { height: 5.5, gap: 0.5 } as const;
const MANY_CELLS = { height: 3.5, gap: 0.375 } as const;

function gridHeight(count: number): number {
  const isFew = count <= FEW;
  const rows = isFew ? count : Math.ceil(Math.min(count, MOST) / 2);
  const { height, gap } = isFew ? FEW_CELLS : MANY_CELLS;
  return rows * height + Math.max(0, rows - 1) * gap;
}

export function stripHeight(count: number, stage: AuctionStage | null): PhoneSize {
  const isOpened = stage === 'opened';
  const hasCells = count > 1 || (isOpened && count > 0);
  const middle = isOpened ? PLOT : count === 0 ? 0 : VALUE;
  const side = hasCells ? CELLS_HEAD + gridHeight(count) : isOpened ? 0 : STEPS;
  return `${LEAD + middle + side}rem`;
}
