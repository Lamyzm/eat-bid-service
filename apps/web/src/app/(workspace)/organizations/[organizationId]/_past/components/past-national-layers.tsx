/**
 * @module 책임: 학교 지난 공고 그림의 전국 낙찰 층 둘 — 그림 틀 뒤 canvas의 옅은 점과, 크게 보기에서 고른 품목의 달별 가운데 선(회색 명도·점선
 * 꼴, 건수 적은 달은 속 빈 점) — 을 그린다. 둘 다 짚을 수 없는 바탕이라 학교 점의 짚기·초점 순서에 들지 않는다.
 */
'use client';

import { useMemo } from 'react';

import { PlotHaze } from '@/shared/ui/plot/plot-haze';
import { PLOT_SERIES_LINES } from '@/shared/ui/plot/plot-legend-layout';

import type { TrendLine } from '../utils/national-filter';
import { hazePixels, trendPoints } from '../utils/national-plot';
import { pastGeometry } from '../utils/past-plot';

interface Span {
  readonly from: number;
  readonly to: number;
  readonly top: number;
}

export function NationalHaze({
  points,
  width,
  height,
  span
}: {
  readonly points: Float64Array;
  readonly width: number;
  readonly height: number;
  readonly span: Span;
}) {
  const { from, to, top } = span;
  // 짚을 때마다 그림이 다시 그려지므로 2만 점의 자리는 크기·범위·점이 바뀔 때만 다시 센다.
  const pixels = useMemo(
    () => hazePixels(points, pastGeometry({ width, height, from, to, top }), { from, to, top }),
    [points, width, height, from, to, top]
  );
  return <PlotHaze width={width} height={height} pixels={pixels} />;
}

export function TrendLines({
  lines,
  width,
  height,
  span
}: {
  readonly lines: readonly TrendLine[];
  readonly width: number;
  readonly height: number;
  readonly span: Span;
}) {
  const geometry = pastGeometry({ width, height, ...span });
  return (
    <g aria-hidden='true' data-slot='school-past-trends'>
      {lines.map((line, index) => {
        const style = PLOT_SERIES_LINES[index] ?? PLOT_SERIES_LINES[0];
        const { points, segments } = trendPoints(line, geometry, span);
        return (
          <g key={line.token} data-trend={line.token}>
            {segments.map((segment) => (
              <polyline
                key={`${segment[0]?.x ?? 0}`}
                points={segment.map((point) => `${point.x},${point.y}`).join(' ')}
                fill='none'
                className={style.className}
                strokeWidth={style.width}
                strokeDasharray={style.dash}
                strokeLinecap='round'
                strokeLinejoin='round'
              />
            ))}
            {points.map((point) => (
              <circle
                key={`${point.x}`}
                cx={point.x}
                cy={point.y}
                r={2.5}
                // 건수가 적은 달은 속 빈 점이다 — 값은 그대로 두고 꼴만 약하게(`THIN_MONTH_COUNT`).
                className={point.thin ? `fill-panel ${style.className}` : style.fillClassName}
                strokeWidth={point.thin ? 1.2 : 0}
              />
            ))}
          </g>
        );
      })}
    </g>
  );
}
