/**
 * @module 책임: 달마다 보기의 판 — 왼쪽 축과 줄 이름, 가운데 그림과 값 표 — 을 한 높이로 세운다. 달이 많으면 가운데만 옆으로 넘어가고, 고른 달의 띠가 그림과 표를 함께
 * 덮는다.
 */
'use client';

import { cn } from '@/shared/lib/cn';
import { groupDigits } from '@/shared/lib/number-format';

import { BoardPlot } from '@/app/(workspace)/auctions/[auctionId]/_components/board-plot';
import { ColumnScroller } from '@/app/(workspace)/auctions/[auctionId]/_components/column-scroller';
import { MONTH_ROWS, type MonthRow } from '../utils/month-rows';
import type { MarketMonth } from '../utils/months';
import { monthSentence } from '../utils/months';
import { monthScale } from '../utils/month-plot';
import { MonthLayers } from './month-layers';

const PLOT_HEIGHT = 150;

export function MonthStage({
  months,
  active,
  chart,
  onHover,
  onPick
}: {
  readonly months: readonly MarketMonth[];
  readonly active: number;
  readonly chart: 'mean' | 'box';
  readonly onHover: (index: number | null) => void;
  readonly onPick: (index: number) => void;
}) {
  const rows = MONTH_ROWS[chart];
  const current = months[active];
  return (
    <div
      className={cn(
        'grid min-h-0 flex-1',
        chart === 'box'
          ? 'grid-cols-[10.25rem_minmax(0,1fr)]'
          : 'grid-cols-[7.25rem_minmax(0,1fr)] sm:grid-cols-[8rem_minmax(0,1fr)]'
      )}
    >
      <div className='flex min-w-0 flex-col'>
        <BoardPlot label='낙찰률 눈금' minHeight={PLOT_HEIGHT}>
          {({ width, height }) => (
            <>
              {monthScale(months, chart, height)
                .ticks.filter(({ y }) => y < height - 44)
                .map(({ value, y, text }) => (
                  <text
                    key={value}
                    x={width - 8}
                    y={y + 4.5}
                    textAnchor='end'
                    className='fill-ink-3 text-table font-medium tabular-nums'
                  >
                    {text}
                  </text>
                ))}
              <SpreadLegend chart={chart} height={height} />
            </>
          )}
        </BoardPlot>
        <ul aria-hidden className='pt-10 text-table font-semibold text-ink-1'>
          {rows.map(({ key, name, icon }) => (
            <li key={key} className='flex h-6 items-center gap-1.5 pl-2.5'>
              <RowIcon icon={icon} />
              <span className='truncate'>{name}</span>
            </li>
          ))}
        </ul>
      </div>
      <ColumnScroller
        label='달 고르기'
        count={months.length}
        active={active}
        columnRem={3.375}
        belowHead={`${rows.length * 1.5}rem`}
        stand={`${chart}${months[0]?.key ?? ''}${months.length}`}
        spoken={current === undefined ? null : monthSentence(current)}
        onHover={onHover}
        onPick={onPick}
      >
        <BoardPlot
          label={`월별 낙찰률 ${months.length}개월. 숫자는 아래 표에 있어요`}
          minHeight={PLOT_HEIGHT}
        >
          {({ width, height }) => (
            <MonthLayers
              months={months}
              chart={chart}
              width={width}
              scale={monthScale(months, chart, height)}
            />
          )}
        </BoardPlot>
        <MonthTable months={months} rows={rows} />
      </ColumnScroller>
    </div>
  );
}

function MonthTable({
  months,
  rows
}: {
  readonly months: readonly MarketMonth[];
  readonly rows: readonly MonthRow[];
}) {
  return (
    <table className='w-full table-fixed border-collapse text-center text-table tracking-tight tabular-nums'>
      <caption className='sr-only'>월별 낙찰률과 낙찰 건수</caption>
      <thead>
        <tr className='h-10 align-bottom'>
          <th scope='col' className='w-0 p-0'>
            <span className='sr-only'>값의 이름</span>
          </th>
          {months.map(({ key, head, year }) => (
            <th key={key} scope='col' className='p-0 pb-1 font-semibold text-ink-2'>
              {year === null ? null : <span className='block leading-4 text-ink-3'>{year}</span>}
              <span className='block leading-4.5 whitespace-nowrap'>{head}</span>
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.map(({ key, name, textOf, icon }) => (
          <tr key={key} className='h-6'>
            <th scope='row' className='p-0'>
              <span className='sr-only'>{name}</span>
            </th>
            {months.map((month) => {
              const text = textOf(month);
              return (
                <td
                  key={month.key}
                  className={cn(
                    'p-0 whitespace-nowrap',
                    text === null
                      ? 'text-ink-3'
                      : icon === 'school'
                        ? 'font-bold text-plot-won-ink'
                        : 'text-ink-1'
                  )}
                >
                  {text === null ? '–' : groupDigits(text)}
                </td>
              );
            })}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function RowIcon({ icon }: { readonly icon: MonthRow['icon'] }) {
  return (
    <svg viewBox='0 0 18 18' className='size-4.5 shrink-0'>
      {icon === 'mean' ? (
        <>
          <path d='M1 9h16' strokeWidth={3} className='stroke-plot-region' />
          <circle cx={9} cy={9} r={4.5} className='fill-plot-region' />
        </>
      ) : icon === 'box' ? (
        <>
          <rect x={3} y={3} width={12} height={12} rx={3} className='fill-plot-region-band' />
          <path d='M3 9h12' strokeWidth={3} className='stroke-plot-region' />
        </>
      ) : icon === 'school' ? (
        <circle cx={9} cy={9} r={6} className='fill-plot-won' />
      ) : null}
    </svg>
  );
}

function SpreadLegend({
  chart,
  height
}: {
  readonly chart: 'mean' | 'box';
  readonly height: number;
}) {
  return (
    <g className='fill-ink-3 text-table font-medium'>
      {chart === 'mean' ? (
        <rect
          x={12}
          y={height - 26}
          width={14}
          height={13}
          rx={3}
          className='fill-plot-region-band'
        />
      ) : (
        <path
          d={`M19 ${height - 28}v17M13 ${height - 28}h12M13 ${height - 11}h12`}
          strokeWidth={2}
          opacity={0.6}
          className='stroke-plot-region'
        />
      )}
      <text x={33} y={height - 15}>
        {chart === 'mean' ? '중간 50%' : '중간 80%'}
      </text>
    </g>
  );
}
