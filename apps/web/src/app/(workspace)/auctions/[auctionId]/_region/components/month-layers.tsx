/** @module 책임: 달마다 보기의 그림 — 중간 50% 띠와 평균 선, 또는 상자와 수염 — 과 그 위의 이 학교 낙찰 점을 그린다. */
import { memo } from 'react';

import type { MarketMonth } from '../utils/months';
import {
  monthPlaces,
  monthScale,
  pathOf,
  schoolDots,
  type MonthPlace,
  type MonthScale
} from '../utils/month-plot';

export const MonthLayers = memo(function MonthLayers({
  months,
  chart,
  width,
  height
}: {
  readonly months: readonly MarketMonth[];
  readonly chart: 'mean' | 'box';
  readonly width: number;
  readonly height: number;
}) {
  const scale = monthScale(months, chart, height);
  const column = width / months.length;
  const places = monthPlaces(months, column);
  const dots = schoolDots(months, column, scale);
  return (
    <>
      {scale.ticks.map(({ value, y }) => (
        <path key={value} d={`M0 ${y}H${width}`} className='stroke-plot-grid' />
      ))}
      {chart === 'mean' ? (
        <MeanLine places={places} scale={scale} />
      ) : (
        <Boxes places={places} scale={scale} column={column} />
      )}
      {chart === 'mean' && dots.length > 1 ? (
        <path
          d={pathOf(dots)}
          className='fill-none stroke-plot-won'
          strokeWidth={2}
          strokeDasharray='1 6'
          strokeLinecap='round'
        />
      ) : null}
      {dots.map(({ key, x, y }) => (
        <circle
          key={key}
          cx={x}
          cy={y}
          r={6.5}
          strokeWidth={2}
          className='fill-plot-won stroke-panel'
        />
      ))}
    </>
  );
});

function MeanLine({
  places,
  scale: { y }
}: {
  readonly places: readonly MonthPlace[];
  readonly scale: MonthScale;
}) {
  const upper = places.map(({ x, spread }) => ({ x, y: y(spread.p75.at) }));
  const lower = places.map(({ x, spread }) => ({ x, y: y(spread.p25.at) }));
  const mean = places.map(({ key, x, spread }) => ({ key, x, y: y(spread.mean.at) }));
  return (
    <>
      {places.length < 2 ? null : (
        <path
          d={`${pathOf([...upper, ...lower.toReversed()])}z`}
          opacity={0.45}
          className='fill-plot-region-band'
        />
      )}
      <path
        d={pathOf(mean)}
        className='fill-none stroke-plot-region'
        strokeWidth={2.5}
        strokeLinejoin='round'
      />
      {mean.map(({ key, x, y: at }) => (
        <circle
          key={key}
          cx={x}
          cy={at}
          r={5}
          strokeWidth={2}
          className='fill-plot-region stroke-panel'
        />
      ))}
    </>
  );
}

function Boxes({
  places,
  scale: { y },
  column
}: {
  readonly places: readonly MonthPlace[];
  readonly scale: MonthScale;
  readonly column: number;
}) {
  const wide = Math.min(34, column * 0.62);
  return places.map(({ key, x, spread }) => {
    const top = y(spread.p90.at);
    const bottom = y(spread.p10.at);
    const upper = y(spread.p75.at);
    const middle = y(spread.p50.at);
    return (
      <g key={key}>
        <path
          d={`M${x} ${top}V${bottom}M${x - 7} ${top}h14M${x - 7} ${bottom}h14`}
          strokeWidth={2}
          className='fill-none stroke-plot-region'
          opacity={0.6}
        />
        <rect
          x={x - wide / 2}
          y={upper}
          width={wide}
          height={Math.max(3, y(spread.p25.at) - upper)}
          rx={4}
          className='fill-plot-region-band'
        />
        <path
          d={`M${x - wide / 2} ${middle}h${wide}`}
          strokeWidth={3}
          className='stroke-plot-region'
        />
      </g>
    );
  });
}
