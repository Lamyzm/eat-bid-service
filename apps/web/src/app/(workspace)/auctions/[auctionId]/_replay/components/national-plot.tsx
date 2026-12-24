/** @module 책임: 공고마다 하한을 0으로 두고 전국 값과 실제 낙찰이 얼마나 떨어졌는지를 칸 색 위에 그린다. 숫자는 오른쪽 표에 있다. */
'use client';

import { BoardPlot } from '@/app/(workspace)/auctions/[auctionId]/_components/board-plot';
import { PlotMark } from '@/app/(workspace)/auctions/[auctionId]/_components/plot-mark';
import { NATIONAL_NAME } from '@/app/(workspace)/auctions/[auctionId]/_utils/eatbid-value';
import { LOOKS } from '@/app/(workspace)/auctions/[auctionId]/_utils/plot-look';
import { nationalPlot, type NationalRow } from '../utils/national-rows';

export function NationalPlot({ rows }: { readonly rows: readonly NationalRow[] }) {
  return (
    <div className='flex min-h-0 flex-1 flex-col text-tile-ink'>
      <BoardPlot label='공고마다 전국 값과 실제 낙찰값이 하한과 얼마나 차이 나는지 그린 그림'>
        {({ width, height }) => {
          const { left, bottom, floorY, ticks, spots, radius } = nationalPlot(rows, {
            width,
            height
          });
          return (
            <>
              <rect
                x={left}
                y={floorY}
                width={width - left}
                height={bottom - floorY}
                rx={8}
                className='fill-tile-ink'
                opacity={0.07}
              />
              {ticks.map(({ y, text }) => (
                <g key={text}>
                  <path d={`M${left} ${y}H${width}`} className='stroke-tile-ink' opacity={0.14} />
                  <text
                    x={left - 8}
                    y={y + 4.5}
                    textAnchor='end'
                    className='fill-tile-sub text-table font-medium'
                  >
                    {text}
                  </text>
                </g>
              ))}
              <path
                d={`M${left} ${floorY}H${width}`}
                strokeWidth={2}
                className='stroke-tile-ink'
                opacity={0.75}
              />
              <text
                x={left - 8}
                y={floorY + 4.5}
                textAnchor='end'
                className='fill-tile-ink text-table font-semibold'
              >
                하한
              </text>
              {spots.map(({ key, x, national, win, low, month }) => (
                <g key={key}>
                  <path
                    d={`M${x} ${national}V${win}`}
                    strokeWidth={2}
                    className='stroke-tile-ink'
                    opacity={0.25}
                  />
                  <circle
                    cx={x}
                    cy={win}
                    r={radius}
                    strokeWidth={1.5}
                    className='fill-plot-won stroke-panel'
                  />
                  <PlotMark look={LOOKS.national} x={x} y={national} radius={radius} low={low} />
                  {month === null ? null : (
                    <text
                      x={x}
                      y={height - 6}
                      textAnchor='middle'
                      className='fill-tile-sub text-table font-medium'
                    >
                      {month}
                    </text>
                  )}
                </g>
              ))}
            </>
          );
        }}
      </BoardPlot>
      <ul className='flex gap-4 pt-1.5 text-table font-medium'>
        <Legend name='실제 낙찰'>
          <circle cx={8} cy={8} r={5} className='fill-plot-won' />
        </Legend>
        <Legend name={NATIONAL_NAME}>
          <PlotMark look={LOOKS.national} x={8} y={8} radius={5} />
        </Legend>
        <Legend name='하한미달'>
          <PlotMark look={LOOKS.national} x={8} y={8} radius={4} low />
        </Legend>
      </ul>
    </div>
  );
}

function Legend({ name, children }: { readonly name: string; readonly children: React.ReactNode }) {
  return (
    <li className='flex items-center gap-1'>
      <svg aria-hidden viewBox='0 0 16 16' className='size-4'>
        {children}
      </svg>
      {name}
    </li>
  );
}
