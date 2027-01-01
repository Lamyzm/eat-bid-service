/** @module 책임: 지금 묶음의 기준이 닿는 자리를 칠하고 그 위에 업체 점을 모두 찍는다. 점이 수천 개까지라 canvas에 그린다(#1676). */
'use client';

import { useCallback } from 'react';

import type { Canvas } from '@/shared/ui/plot/canvas';
import { useCanvas } from '@/shared/ui/plot/use-canvas';

import { dotPlot, type DotPlotInput } from '../utils/dot-plot';

export function DotCanvas({
  input,
  width,
  height
}: {
  readonly input: DotPlotInput;
  readonly width: number;
  readonly height: number;
}) {
  const paint = useCallback(
    ({ context, width: canvasWidth, height: canvasHeight, color }: Canvas) => {
      const plot = dotPlot({ ...input, width, height });
      context.clearRect(0, 0, canvasWidth, canvasHeight);
      if (plot.zone !== null) {
        context.fillStyle = color('--eb-brand-weak');
        context.fillRect(
          plot.zone.x,
          plot.zone.y,
          plot.right - plot.zone.x,
          plot.bottom - plot.zone.y
        );
      }
      const other = color('--eb-ink-5');
      const picked = color('--eb-brand-strong');
      const edge = color('--eb-panel');
      for (const dot of plot.dots) {
        context.beginPath();
        context.arc(dot.x, dot.y, dot.picked ? 4.5 : 2.5, 0, Math.PI * 2);
        context.fillStyle = dot.picked ? picked : other;
        context.fill();
        if (!dot.picked) continue;
        context.strokeStyle = edge;
        context.lineWidth = 1;
        context.stroke();
      }
    },
    [input, width, height]
  );
  const ref = useCanvas(paint);
  return (
    <canvas ref={ref} aria-hidden className='pointer-events-none absolute inset-0 size-full' />
  );
}
