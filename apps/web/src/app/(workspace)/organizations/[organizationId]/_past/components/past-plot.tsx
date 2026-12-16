/**
 * @module 책임: 학교 지난 공고 점 그림 — 하한미달 띠·하한선·가운데 점선·낙찰 점·고른 사업장의 넣은 자리·달 눈금 —
 * 을 그리고, 짚은 점의 팁을 단다. 점은 방향키로도 옮겨 짚는다.
 */
'use client';

import { useState } from 'react';

import { formatCount } from '@/shared/lib/number-format';
import { PlotFrame } from '@/shared/ui/plot/plot-frame';
import { PlotTooltip } from '@/shared/ui/plot/plot-tooltip';

import { useDotFocus } from '@/app/(workspace)/organizations/[organizationId]/_hooks/use-dot-focus';
import type {
  MonthTick,
  PastRow
} from '@/app/(workspace)/organizations/[organizationId]/_utils/school-view';
import {
  keyboardOrder,
  diffSentence,
  ownMinusAward,
  PAST_PLOT_HEIGHT,
  pastPlotModel,
  type PastDot,
  type PastPair
} from '../utils/past-plot';

interface PastPlotProps {
  readonly rows: readonly PastRow[];
  readonly from: number;
  readonly to: number;
  readonly ticks: readonly MonthTick[];
  readonly top: number;
  readonly medianPp: string | null;
  readonly showAwards: boolean;
  /** 넣은 자리를 그릴 사업장이다. 범례에서 껐으면 null이다. */
  readonly business: { readonly businessId: string; readonly name: string } | null;
  readonly label: string;
  /** 그림 보기다. `gap`이면 고른 사업장이 넣은 공고만 내 점과 낙찰 점을 선으로 잇는다. */
  readonly view: 'dots' | 'gap';
  /** 세로 위 끝을 넘어 그리지 않은 낙찰 공고 수다. 있을 때만 그림 위 가장자리 안에 `↑ N건`을 둔다. */
  readonly overCount?: number;
}

/** 차이 글끼리 이만큼(px) 안이면 뒤 글을 빼고 팁에 맡긴다 — 한 달에 두 건이면 글이 겹친다. */
const DIFF_LABEL_GAP = 52;

function PairLines({
  pairs,
  plotRight
}: {
  readonly pairs: readonly PastPair[];
  readonly plotRight: number;
}) {
  let lastLabelX = Number.NEGATIVE_INFINITY;
  return pairs.map((pair) => {
    const showLabel = pair.x - lastLabelX >= DIFF_LABEL_GAP;
    if (showLabel) lastLabelX = pair.x;
    return (
      <g key={pair.id} aria-hidden='true'>
        <line
          x1={pair.x}
          x2={pair.x}
          y1={pair.awardY}
          y2={pair.ownY}
          className='stroke-ink-3'
          strokeWidth={1.5}
        />
        {showLabel ? (
          <text
            // 하한선·가운데 점선 위에 걸려도 읽히게 판 색 테두리를 글 뒤에 깐다. 오른쪽 끝 가까이는 선 왼쪽에 둔다.
            x={pair.x > plotRight - 64 ? pair.x - 7 : pair.x + 7}
            y={(pair.awardY + pair.ownY) / 2 + 4}
            textAnchor={pair.x > plotRight - 64 ? 'end' : 'start'}
            paintOrder='stroke'
            strokeWidth={3}
            strokeLinejoin='round'
            className='fill-ink-2 stroke-panel text-label font-semibold tabular-nums'
          >
            {pair.diffText}
          </text>
        ) : null}
      </g>
    );
  });
}

function Tip({ dot, businessName }: { readonly dot: PastDot; readonly businessName: string }) {
  const { row } = dot;
  const diff = ownMinusAward(row, dot.own);
  // 첫 줄은 사장님이 eaT에서 보는 기초금액 대비 % 값이다. 하한선과의 차(%p)는 세로축이 말하므로 아랫줄로 둔다.
  if (dot.kind === 'own')
    return (
      <div className='grid gap-0.5 text-table tabular-nums'>
        <span className='font-semibold text-ink-1'>
          {businessName} 내 값 {dot.own?.valueText ?? '–'}
        </span>
        <span>{row.dateText} 개찰</span>
        <span>{dot.below ? '하한미달' : '하한선 위'}</span>
        {diff === null ? null : <span>{diffSentence(diff)}</span>}
      </div>
    );
  return (
    <div className='grid gap-0.5 text-table tabular-nums'>
      <span className='font-semibold text-ink-1'>낙찰 값 {row.winningText ?? '–'}</span>
      <span>{row.dateText} 개찰</span>
      <span>하한선과 차이 {row.gapText}</span>
      <span>참여 {row.biddersText}</span>
      {row.winnerName === null ? null : <span>낙찰 업체 {row.winnerName}</span>}
    </div>
  );
}

function Dot({ dot, active }: { readonly dot: PastDot; readonly active: boolean }) {
  if (dot.kind === 'own')
    return (
      <circle
        cx={dot.x}
        cy={dot.y}
        r={active ? 6.5 : 5}
        // 내 점은 하한 위면 파랑, 하한미달이면 빨강으로 채운다(사장님 결정 2026-12-16·확정 시안 core9, screen-system §9.3).
        className={dot.below ? 'fill-danger stroke-panel' : 'fill-brand stroke-panel'}
        strokeWidth={active ? 2.5 : 1.5}
      />
    );
  return (
    <circle
      cx={dot.x}
      cy={dot.y}
      r={active ? 6 : 4.5}
      className='fill-ink-1 stroke-panel'
      strokeWidth={2}
    />
  );
}

function PlotLayers({
  width,
  frame,
  props
}: {
  readonly width: number;
  readonly frame: HTMLDivElement | null;
  readonly props: PastPlotProps;
}) {
  const model = pastPlotModel({
    width,
    from: props.from,
    to: props.to,
    monthTicks: props.ticks,
    rows: props.rows,
    businessId: props.business?.businessId ?? null,
    showAwards: props.showAwards,
    medianPp: props.medianPp,
    top: props.top,
    view: props.view
  });
  const focus = useDotFocus(model.dots, keyboardOrder(model.dots));
  const active = focus.active;
  const height = PAST_PLOT_HEIGHT;
  return (
    <g
      tabIndex={0}
      role='group'
      aria-label='방향키로 점을 옮기면 공고마다 낙찰 값을 읽어 줘요'
      data-slot='school-past-plot'
      onPointerMove={focus.onPointerMove}
      onPointerLeave={focus.onPointerLeave}
      onKeyDown={focus.onKeyDown}
      onBlur={focus.onBlur}
      className='cursor-crosshair outline-none focus-visible:[&>rect:first-child]:stroke-brand'
    >
      <rect x={0} y={0} width={width} height={height} fill='transparent' strokeWidth={2} rx={8} />
      <rect
        x={0}
        y={model.floorY}
        width={model.plotRight}
        height={model.bandBottom - model.floorY}
        className='fill-danger-weak'
      />
      <text x={8} y={model.bandBottom - 8} className='fill-danger text-label'>
        하한미달
      </text>
      {model.levels.map((level) => (
        <g key={level.label}>
          <line x1={0} x2={model.plotRight} y1={level.y} y2={level.y} className='stroke-line' />
          <text
            x={model.plotRight + 8}
            y={level.y + 4}
            className='fill-ink-3 text-label tabular-nums'
          >
            {level.label}
          </text>
        </g>
      ))}
      <line
        x1={0}
        x2={model.plotRight}
        y1={model.floorY}
        y2={model.floorY}
        className='stroke-danger'
        strokeWidth={1.5}
      />
      <text x={model.plotRight + 8} y={model.floorY + 4} className='fill-danger text-label'>
        하한선
      </text>
      {props.overCount === undefined || props.overCount === 0 ? null : (
        // 위 끝을 넘은 공고는 그림 위 가장자리 안 작은 표시로만 둔다(사장님 지적 12-16: 그림 위 설명 줄이 판을 두껍게 했다).
        // 낭독기는 판의 숨은 문장이 말한다(SVG 글의 aria-label은 읽히지 않는다).
        <text
          x={8}
          y={(model.levels.at(-1)?.y ?? 4) + 16}
          aria-hidden='true'
          className='fill-ink-2 text-label font-semibold tabular-nums'
        >
          ↑ {formatCount(props.overCount)}
        </text>
      )}
      <PairLines pairs={model.pairs} plotRight={model.plotRight} />
      {model.medianY === null ? null : (
        <line
          x1={0}
          x2={model.plotRight}
          y1={model.medianY}
          y2={model.medianY}
          className='stroke-ink-1'
          strokeWidth={1.5}
          strokeDasharray='4 4'
        />
      )}
      {model.ticks.map((tick) => (
        <text
          key={tick.label}
          // 맨 왼쪽 달(`26년 1월`)은 가운데 맞춤이면 그림 왼쪽 끝 밖으로 잘린다. 왼쪽 맞춤으로 두면 이웃 달 글을 덮으므로
          // 가운데 맞춤을 지키고 글 반 폭만큼만 안으로 들인다.
          x={Math.max(tick.x, tick.label.length * 4 + 2)}
          y={height - 6}
          textAnchor='middle'
          className='fill-ink-3 text-label'
        >
          {tick.label}
        </text>
      ))}
      {/* 짚은 점 표지(시안 core9 school): 위에서 점까지 내려오는 세로 점선과 점을 두르는 고리. 커서가 정확히 점 위가 아니어도 어느 점을
          읽는지 보인다. */}
      {active === null ? null : (
        <g aria-hidden='true' data-slot='school-past-focus'>
          <line
            x1={active.x}
            x2={active.x}
            y1={model.levels.at(-1)?.y ?? 0}
            y2={model.bandBottom}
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
      {/* 내 사업장 점을 낙찰 점 위에 그린다 — 같은 자리에 겹쳐도 파랑이 가려지지 않게. */}
      {model.dots
        .toSorted((a, b) => Number(a.kind === 'own') - Number(b.kind === 'own'))
        .map((dot) => (
          <Dot key={dot.id} dot={dot} active={active?.id === dot.id} />
        ))}
      <text className='sr-only' aria-live='polite'>
        {active === null
          ? ''
          : active.kind === 'own'
            ? `${props.business?.name ?? ''} 내 값 ${active.own?.valueText ?? ''}, ${active.row.dateText} 개찰`
            : `낙찰 값 ${active.row.winningText ?? ''}, ${active.row.dateText} 개찰, 하한선과 차이 ${active.row.gapText ?? ''}`}
      </text>
      {/* 팁은 body 아래로 띄우는 포털이라 그림 안에 두어도 SVG에 HTML이 들어가지 않는다. */}
      <PlotTooltip frame={frame} point={active}>
        {active === null ? null : <Tip dot={active} businessName={props.business?.name ?? ''} />}
      </PlotTooltip>
    </g>
  );
}

export function PastPlot(props: PastPlotProps) {
  const [frame, setFrame] = useState<HTMLDivElement | null>(null);
  return (
    <PlotFrame
      height={PAST_PLOT_HEIGHT}
      label={props.label}
      onFrame={setFrame}
      svgProps={{ role: 'group' }}
    >
      {(width) => <PlotLayers width={width} frame={frame} props={props} />}
    </PlotFrame>
  );
}
