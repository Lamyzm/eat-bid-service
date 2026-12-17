/**
 * @module 책임: 지역 낙찰 점 그림의 낱 표지 — 낙찰 점·내 점(하한미달 빨강), 짚은 점의 팁 내용, 그림 틀 뒤 전국 낙찰 옅은 점 — 을 그린다. 그림
 * 틀·축·짚기는 `award-plot`이 맡는다.
 */
'use client';

import { useMemo } from 'react';

import { PlotHaze } from '@/shared/ui/plot/plot-haze';

import { awardGeometry, type AwardDot } from '../utils/award-dots';

export function Haze({
  points,
  width,
  height,
  span
}: {
  readonly points: Float64Array;
  readonly width: number;
  readonly height: number;
  readonly span: { readonly from: number; readonly to: number; readonly top: number };
}) {
  const { from, to, top } = span;
  // 짚을 때마다 그림이 다시 그려지므로 2만 점의 자리는 크기·범위·점이 바뀔 때만 다시 센다. 기간 밖·위 끝 위의 바탕 점은 세지 않고 뺀다.
  const pixels = useMemo(() => {
    const geometry = awardGeometry({ width, height, from, to, top });
    const out = new Float32Array(points.length);
    let used = 0;
    for (let index = 0; index + 1 < points.length; index += 2) {
      const at = points[index] ?? 0;
      const gap = points[index + 1] ?? 0;
      if (at < from || at > to || gap > top) continue;
      out[used] = geometry.xOf(at);
      out[used + 1] = geometry.yOf(gap);
      used += 2;
    }
    return out.subarray(0, used);
  }, [points, width, height, from, to, top]);
  return <PlotHaze width={width} height={height} pixels={pixels} />;
}

/** 내 값의 하한 거리 글이다. 하한미달은 낙찰이 아니라 하한과의 거리로 쓴다(화면 글 사전 `하한보다 N%p 아래`). */
export function mineGapText(below: boolean, gapText: string): string {
  return below ? `하한보다 ${gapText.replace(/^[−-]/, '')} 아래` : `하한선과 차이 ${gapText}`;
}

export function Tip({ dot }: { readonly dot: AwardDot }) {
  if (dot.kind === 'mine')
    return (
      <div className='grid gap-0.5 text-table tabular-nums'>
        <span className='font-semibold text-ink-1'>{dot.bid.businessName} 내 값</span>
        <span>{dot.bid.dateText} 개찰</span>
        <span>{mineGapText(dot.below, dot.bid.gapText)}</span>
        {dot.bid.won ? <span>낙찰</span> : null}
      </div>
    );
  return (
    <div className='grid gap-0.5 text-table tabular-nums'>
      <span className='font-semibold text-ink-1'>{dot.award.schoolName}</span>
      <span>{dot.award.dateText} 개찰</span>
      <span>낙찰 값 하한선과 차이 {dot.award.gapText}</span>
    </div>
  );
}

export function Dot({ dot, active }: { readonly dot: AwardDot; readonly active: boolean }) {
  if (dot.kind === 'mine')
    return (
      <circle
        cx={dot.x}
        cy={dot.y}
        r={active ? 6.5 : 5}
        className={dot.below ? 'fill-danger stroke-panel' : 'fill-brand stroke-panel'}
        strokeWidth={active ? 2.5 : 1.5}
      />
    );
  return (
    <circle
      cx={dot.x}
      cy={dot.y}
      r={active ? 5.5 : 3.5}
      className='fill-ink-1 stroke-panel'
      strokeWidth={1.5}
    />
  );
}
