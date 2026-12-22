/**
 * @module 책임: 그림 바로 위 범례 칸 — 계열마다 표지·이름·지금 값을 가로 한 줄로 잇고(켜고 끄는 계열은 그 묶음 자체가 눈 아이콘 단추),
 * 끝에 세로축 이름을 두며, 칸 높이를 폭 질의로 한 줄·두 줄 중에 정한다 — 를 그린다. 줄의 글과 짚은 값은 부르는 그림이 정한다(screen-system §9.6).
 */
'use client';

import { cn } from '@/shared/lib/cn';
import { Icons } from '@/shared/ui/icons';
import { Toggle } from '@/shared/ui/toggle';

import {
  PLOT_SERIES_LINES,
  type PlotLegendEntry,
  type PlotLegendRow,
  type PlotSwatch
} from './plot-legend-layout';

function Swatch({ kind }: { readonly kind: PlotSwatch }) {
  switch (kind) {
    case 'dot':
    case 'mine':
      return (
        <svg viewBox='0 0 10 10' className='size-2.5' aria-hidden='true'>
          {/* 내 점 표지만 파랑이다(§9.3). */}
          <circle cx={5} cy={5} r={4} className={kind === 'mine' ? 'fill-brand' : 'fill-ink-1'} />
        </svg>
      );
    case 'bar':
      return (
        <svg viewBox='0 0 8 10' className='h-2.5 w-2' aria-hidden='true'>
          <rect x={0} y={0} width={8} height={10} rx={1} className='fill-ink-2' />
        </svg>
      );
    case 'line':
    case 'dash':
      return (
        <svg viewBox='0 0 16 6' className='h-1.5 w-4' aria-hidden='true'>
          <path
            d='M0 3h16'
            className={kind === 'line' ? 'stroke-ink-2' : 'stroke-ink-1'}
            strokeWidth={kind === 'line' ? 2 : 1.5}
            strokeDasharray={kind === 'dash' ? '4 4' : undefined}
          />
        </svg>
      );
    case 'haze':
      return (
        // 바탕의 옅은 점 셋이다. 그림의 canvas 점과 같은 글자 3 회색을 흐리게 둔다.
        <svg viewBox='0 0 12 10' className='h-2.5 w-3' aria-hidden='true'>
          <rect x={1} y={5} width={2} height={2} className='fill-ink-3 opacity-60' />
          <rect x={5} y={2} width={2} height={2} className='fill-ink-3 opacity-60' />
          <rect x={9} y={6} width={2} height={2} className='fill-ink-3 opacity-60' />
        </svg>
      );
    case 'series-1':
    case 'series-2':
    case 'series-3': {
      const line = PLOT_SERIES_LINES.find((style) => style.swatch === kind) ?? PLOT_SERIES_LINES[0];
      return (
        <svg viewBox='0 0 16 6' className='h-1.5 w-4' aria-hidden='true'>
          <path
            d='M0 3h16'
            className={line.className}
            strokeWidth={line.width}
            strokeDasharray={line.dash}
            strokeLinecap='round'
          />
        </svg>
      );
    }
    case 'none':
      return null;
    case 'stem':
    case 'open':
      return (
        <svg viewBox='0 0 6 12' className='h-3 w-1.5' aria-hidden='true'>
          <path
            d='M3 0v12'
            className={kind === 'stem' ? 'stroke-ink-3' : 'stroke-ink-2'}
            strokeWidth={1.5}
            strokeDasharray={kind === 'open' ? '3 3' : undefined}
          />
        </svg>
      );
  }
}

function RowBody({ row }: { readonly row: PlotLegendEntry }) {
  return (
    <>
      <Swatch kind={row.swatch} />
      <span className='text-ink-2'>{row.name}</span>
      {/* 값은 짚을 때마다 바뀐다. 켜고 끄는 단추의 이름에 섞이면 짚을 때마다 단추 이름이 바뀌므로 단추는 계열 이름만 이름으로 쓴다(아래 aria-label).
          값은 그림의 낭독 글(aria-live)이 따로 읽는다. */}
      {row.value === '' ? null : (
        <span className='font-semibold text-ink-1 tabular-nums'>{row.value}</span>
      )}
    </>
  );
}

/**
 * 범례 칸이 한 줄(24) 높이가 되는 칸 폭이다. 그보다 좁으면 두 줄(24 + 틈 4 + 24) 높이를 처음부터 차지한다 — 짚은 값으로 글 폭이 바뀌어 줄이 넘어가도
 * 그림이 흔들리지 않게 높이를 글이 아니라 칸 폭(CSS 폭 질의)이 정한다. 부르는 그림은 범례 글이 가장 길 때 한 줄에 드는 단계를 고른다
 * (layout-grammar 시험이 375~7680에서 넘침이 없는지 본다).
 */
const ONE_LINE_FROM = {
  '2xs': 'h-13 @2xs/plot-legend:h-6',
  lg: 'h-13 @lg/plot-legend:h-6',
  xl: 'h-13 @xl/plot-legend:h-6',
  '2xl': 'h-13 @2xl/plot-legend:h-6'
} as const;

export function PlotLegend({
  rows,
  label,
  axis,
  oneLineFrom = 'lg',
  reserve
}: {
  readonly rows: readonly PlotLegendRow[];
  /** 범례 묶음 이름이다(`낙찰 값 분포 범례`처럼 그림마다 다르게). 한 화면에 그림이 여럿이면 낭독기가 이 이름으로 범례를 가른다. */
  readonly label: string;
  /** 범례 칸 오른쪽 끝에 두는 세로축 이름이다(예: `낙찰 공고 수`). 축 이름에 줄을 따로 쓰지 않는다(§9.6). */
  readonly axis?: string;
  readonly oneLineFrom?: keyof typeof ONE_LINE_FROM;
  /**
   * 줄이 나중에 생기거나 늘어나는 범례의 칸 높이다(폭 질의 클래스, 예: `h-20 @2xl/plot-legend:h-13`). 주면 `oneLineFrom` 대신 이 높이를 쓰고
   * 줄이 없어도 칸을 비워 둔다 — 고르기로 줄이 생길 때 그림이 밀리지 않게 가장 많은 줄 수로 처음부터 잡는다(§9.6).
   */
  readonly reserve?: string;
}) {
  if (rows.length === 0 && axis === undefined && reserve === undefined) return null;
  // 자리만 잡아 둔 빈 칸(`reserve`)은 낭독기에서 뺀다 — 이름만 남은 빈 범례 무리를 읽지 않게.
  const empty = rows.length === 0 && axis === undefined;
  return (
    <div
      data-slot='plot-legend'
      className='@container/plot-legend'
      aria-hidden={empty || undefined}
    >
      <div
        role={empty ? undefined : 'group'}
        aria-label={empty ? undefined : label}
        className={cn(
          // 두 줄로 꺾이면 줄 사이를 4 띄운다 — 붙으면 짚은 줄의 눌림 면이 윗줄 글에 닿는다.
          'flex flex-wrap content-start items-center gap-x-3 gap-y-1 px-1',
          reserve ?? ONE_LINE_FROM[oneLineFrom]
        )}
      >
        {rows.map((row) =>
          row.toggle === undefined ? (
            <div
              key={row.id}
              className='flex h-6 items-center gap-1.5 text-table whitespace-nowrap'
            >
              <RowBody row={row} />
            </div>
          ) : (
            <Toggle
              key={row.id}
              variant='legend'
              pressed={row.toggle.pressed}
              onPressedChange={row.toggle.onPressedChange}
              aria-label={row.name}
              className={cn(
                '-mx-1 h-6 rounded-badge px-1 hover:bg-press',
                // 끈 계열은 표지·이름·값을 함께 흐린다. 눈 아이콘이 감긴 꼴로 바뀌어 색만으로 상태를 말하지 않는다.
                '[&[aria-pressed=false]>*:not(:last-child)]:opacity-40',
                'focus-visible:ring-0 focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-ink-1'
              )}
            >
              <RowBody row={row} />
              {row.toggle.pressed ? (
                <Icons.eye aria-hidden='true' className='size-4 text-ink-3' />
              ) : (
                <Icons.eyeOff aria-hidden='true' className='size-4 text-ink-3' />
              )}
            </Toggle>
          )
        )}
        {axis === undefined ? null : (
          // 축 이름은 계열 줄과 세로 금으로 가른다 — 좁은 칸에서 둘째 줄 끝 항목에 붙으면 값의 단위처럼 읽힌다. 금은 줄 사이 틈(12) 가운데에
          // 떠서 폭을 더 차지하지 않는다(375에서 두 줄 안에 든다). 그림 요약 글은 축을 말하지 않으므로 낭독기는 `세로축`을 앞에 붙여 듣는다.
          <span className='relative ml-auto flex h-6 items-center text-label whitespace-nowrap text-ink-3 before:absolute before:-left-1.5 before:h-3 before:w-px before:bg-line'>
            <span className='sr-only'>세로축 </span>
            {axis}
          </span>
        )}
      </div>
    </div>
  );
}
