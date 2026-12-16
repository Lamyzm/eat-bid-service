/**
 * @module 책임: 기초금액과 참여 업체 판 — 범례, 산점도(기초금액은 로그 눈금)(지난 공고 점·열린 공고 기초금액 세로선), 짚은 점 팁 — 을 지난 공고와 같은
 * 조건으로 그린다. 점은 방향키로도 옮겨 짚는다.
 */
'use client';

import { useState } from 'react';

import { formatCount } from '@/shared/lib/number-format';
import { EmptyState } from '@/shared/ui/empty-state';
import { PlotFrame } from '@/shared/ui/plot/plot-frame';
import { PlotTooltip } from '@/shared/ui/plot/plot-tooltip';

import { useDotFocus } from '@/app/(workspace)/organizations/[organizationId]/_hooks/use-dot-focus';
import type {
  OpenNoticesView,
  PastView
} from '@/app/(workspace)/organizations/[organizationId]/_utils/school-view';
import { usePastConditions } from '@/app/(workspace)/organizations/[organizationId]/_past/hooks/use-past-conditions';
import { filterPast } from '@/app/(workspace)/organizations/[organizationId]/_past/utils/filter-past';
import { SCATTER_HEIGHT, scatterModel, type ScatterDot } from '../utils/scatter-plot';

type OpenBase = { readonly id: string; readonly base: number; readonly baseText: string };

function Layers({
  width,
  frame,
  rows,
  open
}: {
  readonly width: number;
  readonly frame: HTMLDivElement | null;
  readonly rows: ReturnType<typeof filterPast>;
  readonly open: readonly OpenBase[];
}) {
  const model = scatterModel({ width, rows, open });
  const order = model.dots.toSorted((left, right) => left.x - right.x);
  const focus = useDotFocus<ScatterDot>(model.dots, order);
  const active = focus.active;
  return (
    <g
      tabIndex={0}
      role='group'
      aria-label='방향키로 점을 옮기면 공고마다 기초금액과 참여 업체 수를 읽어 줘요'
      onPointerMove={focus.onPointerMove}
      onPointerLeave={focus.onPointerLeave}
      onKeyDown={focus.onKeyDown}
      onBlur={focus.onBlur}
      className='cursor-crosshair outline-none focus-visible:[&>rect:first-child]:stroke-brand'
    >
      <rect
        x={0}
        y={0}
        width={width}
        height={SCATTER_HEIGHT}
        fill='transparent'
        strokeWidth={2}
        rx={8}
      />
      <text x={0} y={14} className='fill-ink-2 text-label'>
        참여 업체(곳)
      </text>
      <text x={model.plotRight} y={14} textAnchor='end' className='fill-ink-2 text-label'>
        기초금액(원)
      </text>
      {model.yTicks.map((tick) => (
        <g key={tick.label}>
          <line x1={0} x2={model.plotRight} y1={tick.y} y2={tick.y} className='stroke-line' />
          <text
            x={model.plotRight + 8}
            y={tick.y + 4}
            className='fill-ink-3 text-label tabular-nums'
          >
            {tick.label}
          </text>
        </g>
      ))}
      {model.xTicks.map((tick) => (
        <g key={tick.label}>
          <line
            x1={tick.x}
            x2={tick.x}
            y1={model.plotTop}
            y2={model.plotBottom}
            className='stroke-line'
            strokeDasharray='2 4'
          />
          <text
            x={tick.x}
            y={SCATTER_HEIGHT - 6}
            textAnchor='middle'
            className='fill-ink-3 text-label tabular-nums'
          >
            {tick.label}
          </text>
        </g>
      ))}
      {model.openLines.map((line) => (
        <line
          key={line.id}
          x1={line.x}
          x2={line.x}
          y1={model.plotTop}
          y2={model.plotBottom}
          className='stroke-ink-2'
          strokeWidth={1.5}
          strokeDasharray='4 4'
        />
      ))}
      {model.dots.map((dot) => (
        <circle
          key={dot.id}
          cx={dot.x}
          cy={dot.y}
          r={active?.id === dot.id ? 6 : 4.5}
          className='fill-ink-1 stroke-panel'
          fillOpacity={0.85}
          strokeWidth={2}
        />
      ))}
      {/* 짚은 점 표지는 지난 공고 그림과 같다(시안 core9 school): 세로 점선과 고리. */}
      {active === null ? null : (
        <g aria-hidden='true'>
          <line
            x1={active.x}
            x2={active.x}
            y1={model.plotTop}
            y2={model.plotBottom}
            className='stroke-ink-3'
            strokeDasharray='2 3'
          />
          <circle
            cx={active.x}
            cy={active.y}
            r={9}
            fill='none'
            className='stroke-ink-1'
            strokeWidth={1.5}
          />
        </g>
      )}
      <text className='sr-only' aria-live='polite'>
        {active === null
          ? ''
          : `${active.row.dateText} 기초금액 ${active.row.baseText}, 참여 ${active.row.biddersText}`}
      </text>
      <PlotTooltip frame={frame} point={active}>
        {active === null ? null : (
          <div className='grid gap-0.5 text-table tabular-nums'>
            <span className='font-semibold text-ink-1'>{active.row.dateText} 개찰</span>
            <span>기초금액 {active.row.baseText}</span>
            <span>참여 {active.row.biddersText}</span>
          </div>
        )}
      </PlotTooltip>
    </g>
  );
}

export function ScatterPanel({
  view,
  open,
  schoolName
}: {
  readonly view: PastView;
  readonly open: OpenNoticesView;
  readonly schoolName: string;
}) {
  const { conditions } = usePastConditions(view);
  const [frame, setFrame] = useState<HTMLDivElement | null>(null);
  const rows = filterPast(view, conditions).filter((row) => row.bidders !== null && row.base > 0);
  const openBases: readonly OpenBase[] =
    open.kind === 'rows'
      ? open.rows.flatMap((row) =>
          row.base === null || row.baseText === null
            ? []
            : [{ id: row.auctionId, base: row.base, baseText: row.baseText }]
        )
      : [];
  return (
    <section
      aria-labelledby='school-scatter-title'
      data-slot='school-scatter'
      className='grid min-w-0 grid-cols-1 content-start gap-3 rounded-panel bg-panel px-panel py-5 shadow-panel'
    >
      <div className='flex items-baseline justify-between gap-3'>
        <h2 id='school-scatter-title' className='text-label font-bold text-ink-1'>
          기초금액과 참여 업체
        </h2>
        <span className='text-table text-ink-3'>{formatCount(rows.length)} · 위와 같은 조건</span>
      </div>
      {rows.length === 0 ? (
        <EmptyState title='조건에 맞는 공고가 없어요' />
      ) : (
        <>
          <div className='flex flex-wrap items-center gap-x-4 gap-y-1 text-table text-ink-2'>
            <span className='inline-flex items-center gap-1.5'>
              <svg viewBox='0 0 10 10' className='size-2.5' aria-hidden='true'>
                <circle cx={5} cy={5} r={4} className='fill-ink-1' />
              </svg>
              지난 공고 하나
            </span>
            {openBases.length === 0 ? null : (
              <span className='inline-flex items-center gap-1.5'>
                <svg viewBox='0 0 8 12' className='h-3 w-2' aria-hidden='true'>
                  <path
                    d='M4 0v12'
                    className='stroke-ink-2'
                    strokeWidth={1.5}
                    strokeDasharray='3 3'
                  />
                </svg>
                열린 공고의 기초금액
              </span>
            )}
          </div>
          <PlotFrame
            height={SCATTER_HEIGHT}
            label={`${schoolName} 지난 공고의 기초금액과 참여 업체 수 산점도`}
            onFrame={setFrame}
            svgProps={{ role: 'group' }}
          >
            {(width) => <Layers width={width} frame={frame} rows={rows} open={openBases} />}
          </PlotFrame>
        </>
      )}
    </section>
  );
}
