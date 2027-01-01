/** @module 책임: 접힌 지난 낙찰 그림의 열 아래에 공고의 이름과 낙찰값을 두 줄로 적는다. */
import { rateDigits } from '@/app/(workspace)/auctions/[auctionId]/_utils/rate';
import type { PastColumn } from '../utils/past-plot';
import { columnNames } from '../utils/round-head';

export function FaceFoot({
  columns,
  openId,
  bottom
}: {
  readonly columns: readonly PastColumn[];
  readonly openId: string;
  /** 그림의 아래 끝이다. */
  readonly bottom: number;
}) {
  const names = columnNames(columns, openId);
  return columns.map(({ round, x }, index) => (
    <g key={round.auctionId} textAnchor='middle' className='text-table tabular-nums'>
      <text
        x={x}
        y={bottom - 26}
        className={
          round.auctionId === openId ? 'fill-ink-1 font-bold' : 'fill-tile-sub font-medium'
        }
      >
        {names[index]}
      </text>
      <text x={x} y={bottom - 7} className='fill-plot-won-ink font-bold'>
        {round.win === null ? null : rateDigits(round.win.rate)}
      </text>
    </g>
  ));
}
