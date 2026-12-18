/**
 * @module 책임: 하한선 둘레 분포 판 — 0.02%p 칸 막대, 하한선·낙찰·내 사업장 표지(번호 이름표), 범위 밖 건수, 아래 숫자 줄 — 을 그린다.
 */
'use client';

import { PlotFrame } from '@/shared/ui/plot/plot-frame';
import { linearScale } from '@/shared/ui/plot/scale';
import { StatStrip } from '@/shared/ui/stat-strip';

import { plotNumber } from '@/app/(workspace)/auctions/[auctionId]/_utils/decimal';
import { FLOOR_SPREAD_PLOT_HEIGHT } from '../utils/panel-heights';
import type { FloorSpreadView } from '../utils/post-view';

const H = FLOOR_SPREAD_PLOT_HEIGHT;
const BASE_Y = H - 22;
const TOP_Y = 56;
/** 표지 점의 높이다. 그 위 두 줄이 이름표 자리다(가까운 표지는 둘째 줄로 올린다). */
const MARK_Y = 44;
const LABEL_Y = [14, 30] as const;
/** 이름표 사이 최소 틈(px)이다. */
const LABEL_GAP = 4;

/** 이름표 글 폭(px)의 어림이다. 한글은 숫자보다 넓다. */
function labelWidth(text: string): number {
  return [...text].reduce((sum, char) => sum + (/[0-9]/u.test(char) ? 8 : 14), 0);
}

interface SpreadMark {
  readonly id: string;
  readonly x: number;
  readonly text: string;
  readonly kind: 'winner' | 'mine';
  readonly under: boolean;
}

/**
 * 이름표를 왼쪽부터 놓으며 앞 이름표와 겹치면 다른 줄로 보낸다. 두 줄이 다 차면 그 이름표는 달지 않는다 — 붙은 번호는 `123`처럼 다른
 * 숫자로 읽히므로 겹쳐 두지 않는다. 이름표 없는 점의 사업장은 오른쪽 내 결과 줄과 명단 표가 말한다.
 */
function lanesOf(marks: readonly SpreadMark[]): ReadonlyMap<string, number> {
  const lanes = new Map<string, number>();
  // 낙찰 이름표를 먼저 놓아 늘 단다. 내 사업장 번호는 그 뒤 왼쪽부터 빈 줄을 찾는다.
  const order = [
    ...marks.filter((mark) => mark.kind === 'winner'),
    ...marks.filter((mark) => mark.kind !== 'winner').toSorted((left, right) => left.x - right.x)
  ];
  const placed: { readonly lane: number; readonly start: number; readonly end: number }[] = [];
  for (const mark of order) {
    const half = labelWidth(mark.text) / 2;
    const start = mark.x - half;
    const end = mark.x + half;
    const lane = [0, 1].find((candidate) =>
      placed.every(
        (other) =>
          other.lane !== candidate ||
          start - other.end >= LABEL_GAP ||
          other.start - end >= LABEL_GAP
      )
    );
    if (lane === undefined) continue;
    placed.push({ lane, start, end });
    lanes.set(mark.id, lane);
  }
  return lanes;
}

const TICKS = [-0.1, 0, 0.1, 0.2, 0.3, 0.4, 0.5, 0.6];
/** 좁은 그림(560px 미만)은 눈금 글이 붙지 않게 하한선(0)부터 0.2%p마다만 둔다. */
const NARROW_TICKS = [0, 0.2, 0.4, 0.6];

function Bars({ width, view }: { readonly width: number; readonly view: FloorSpreadView }) {
  const x = linearScale([plotNumber(view.minPp), plotNumber(view.maxPp)], [8, width - 8]);
  const most = Math.max(1, ...view.bins.map((bin) => bin.count));
  const y = linearScale([0, most], [BASE_Y, TOP_Y]);
  const step = (x.toPixel(0.02) - x.toPixel(0)) * 0.86;
  const floorX = x.toPixel(0);
  const ticks = width < 560 ? NARROW_TICKS : TICKS;
  return (
    <g>
      <rect
        x={8}
        y={TOP_Y - 6}
        width={Math.max(0, floorX - 8)}
        height={BASE_Y - TOP_Y + 6}
        className='fill-danger-weak'
      />
      {/* 띠가 글보다 좁으면 글이 하한선 막대를 덮으므로 띠 색만 남긴다. */}
      {floorX - 8 >= 72 ? (
        <text x={12} y={TOP_Y + 8} className='fill-danger text-label'>
          하한미달
        </text>
      ) : null}
      {view.bins.map((bin) =>
        bin.count === 0 ? null : (
          <rect
            key={bin.fromPp}
            x={x.toPixel(plotNumber(bin.fromPp))}
            y={y.toPixel(bin.count)}
            width={step}
            height={BASE_Y - y.toPixel(bin.count)}
            className='fill-ink-2'
          />
        )
      )}
      <line x1={8} x2={width - 8} y1={BASE_Y} y2={BASE_Y} className='stroke-line' />
      <line
        x1={floorX}
        x2={floorX}
        y1={TOP_Y - 6}
        y2={BASE_Y}
        className='stroke-danger'
        strokeWidth={1.5}
      />
      {/* 범위 밖 점은 끝에 눌러 그리면 하한선 가까이 넣은 것처럼 읽히므로 그리지 않는다 — 위 `범위 밖` 줄이 센다. */}
      <SpreadMarks view={view} toPixel={(gap) => x.toPixel(gap)} />
      {/* 하한선 바로 위 칸 막대가 높으면 글이 막대 위에 놓이므로 판 색 테두리로 글자를 막대에서 띄운다. 표지 점선보다 뒤에 그려 선이 글을 지나지 않는다. */}
      <text
        x={floorX + 6}
        y={TOP_Y + 8}
        className='fill-danger stroke-panel text-label'
        strokeWidth={4}
        paintOrder='stroke'
        strokeLinejoin='round'
      >
        하한선
      </text>
      {ticks.map((tick) => (
        <text
          key={tick}
          x={x.toPixel(tick)}
          y={H - 4}
          // 양 끝 눈금 글은 가운데 맞춤이면 판 밖으로 잘리므로 안쪽으로 붙인다.
          textAnchor={tick === -0.1 ? 'start' : tick === 0.6 ? 'end' : 'middle'}
          className='fill-ink-3 text-label tabular-nums'
        >
          {tick === 0 ? '0' : `${tick > 0 ? '+' : '−'}${Math.abs(tick).toFixed(2)}`}
        </text>
      ))}
    </g>
  );
}

function SpreadMarks({
  view,
  toPixel
}: {
  readonly view: FloorSpreadView;
  readonly toPixel: (gap: number) => number;
}) {
  // 범위 밖 셈(`present-floor-spread`)과 같은 경계다 — 아래 끝은 안, 위 끝은 밖.
  const inside = (gapPp: string) => {
    const gap = plotNumber(gapPp);
    return gap >= plotNumber(view.minPp) && gap < plotNumber(view.maxPp);
  };
  const marks: SpreadMark[] = [
    ...(view.winnerGapPp === null || !inside(view.winnerGapPp)
      ? []
      : [
          {
            id: 'winner',
            x: toPixel(plotNumber(view.winnerGapPp)),
            text: '낙찰',
            kind: 'winner' as const,
            under: false
          }
        ]),
    ...view.marks
      .filter((mark) => inside(mark.gapPp))
      .map((mark) => ({
        id: mark.id,
        x: toPixel(plotNumber(mark.gapPp)),
        text: String(mark.number),
        kind: 'mine' as const,
        under: mark.under
      }))
  ];
  const lanes = lanesOf(marks);
  return (
    <g data-slot='spread-marks'>
      {marks.map((mark) => (
        <g key={mark.id} data-slot='spread-mark' data-kind={mark.kind}>
          <line
            x1={mark.x}
            x2={mark.x}
            y1={MARK_Y + 4}
            y2={BASE_Y}
            className='stroke-ink-3'
            strokeDasharray='2 2'
          />
          {mark.kind === 'winner' ? (
            <circle
              cx={mark.x}
              cy={MARK_Y}
              r={5}
              strokeWidth={2}
              className='fill-ink-1 stroke-panel'
            />
          ) : (
            <circle
              cx={mark.x}
              cy={MARK_Y}
              r={4}
              strokeWidth={1.5}
              className={mark.under ? 'fill-panel stroke-danger' : 'fill-panel stroke-ink-1'}
            />
          )}
          {lanes.has(mark.id) ? (
            <text
              x={mark.x}
              y={LABEL_Y[lanes.get(mark.id) ?? 0]}
              textAnchor='middle'
              className='fill-ink-1 text-label font-semibold tabular-nums'
            >
              {mark.text}
            </text>
          ) : null}
        </g>
      ))}
    </g>
  );
}

export function FloorSpreadPanel({ view }: { readonly view: FloorSpreadView }) {
  return (
    <section
      aria-labelledby='floor-spread-title'
      data-slot='floor-spread-panel'
      className='grid gap-3 rounded-panel bg-panel px-panel py-5 shadow-panel'
    >
      <div className='flex flex-wrap items-baseline justify-between gap-3'>
        <h2 id='floor-spread-title' className='text-label font-bold text-ink-1'>
          하한선 둘레 분포
        </h2>
        <span className='text-table text-ink-3'>
          {view.totalText} · {view.binText}
        </span>
      </div>
      <p className='min-h-5 text-table text-ink-3'>{view.outsideText ?? ''}</p>
      <PlotFrame height={H} label='명단 값이 하한선 둘레에 몇 곳씩 놓였는지 0.02%p 칸으로 센 막대'>
        {(width) => <Bars width={width} view={view} />}
      </PlotFrame>
      <div className='min-h-16'>
        <StatStrip items={view.stats} />
      </div>
    </section>
  );
}
