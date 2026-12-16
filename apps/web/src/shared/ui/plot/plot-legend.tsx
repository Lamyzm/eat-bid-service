/**
 * @module 책임: 그림 칸 위-왼쪽에 겹쳐 놓는 범례 — 계열마다 표지·이름·지금 값 한 줄, 켜고 끄는 계열은 줄 자체가 눈 아이콘 단추 — 를 그린다.
 * 줄 높이와 그림을 비울 높이는 `plot-legend-layout`이, 줄의 글과 짚은 값은 부르는 그림이 정한다(screen-system §9.6).
 */
'use client';

import { cn } from '@/shared/lib/cn';
import { Icons } from '@/shared/ui/icons';
import { Toggle } from '@/shared/ui/toggle';

import type { PlotLegendEntry, PlotLegendRow, PlotSwatch } from './plot-legend-layout';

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
      <span className='font-semibold text-ink-1 tabular-nums'>{row.value}</span>
    </>
  );
}

export function PlotLegend({
  rows,
  label
}: {
  readonly rows: readonly PlotLegendRow[];
  /** 범례 묶음 이름이다(`낙찰 값 분포 범례`처럼 그림마다 다르게). 한 화면에 그림이 여럿이면 낭독기가 이 이름으로 범례를 가른다. */
  readonly label: string;
}) {
  if (rows.length === 0) return null;
  return (
    // 그림 틀 위에 겹치지만 빈 자리는 마우스를 그림에 넘긴다 — 줄(단추)만 마우스를 받는다. 틀 왼쪽에서 8 들여 그림 틀의 검정 초점
    // 테두리가 첫 표지를 가리지 않는다(§9.6).
    <div
      role='group'
      aria-label={label}
      data-slot='plot-legend'
      className='pointer-events-none absolute top-0 left-2 z-10 flex flex-col items-start'
    >
      {rows.map((row) =>
        row.toggle === undefined ? (
          <div key={row.id} className='flex h-6 items-center gap-1.5 text-table whitespace-nowrap'>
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
              'pointer-events-auto -mx-1 h-6 rounded-badge px-1 hover:bg-press',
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
    </div>
  );
}
