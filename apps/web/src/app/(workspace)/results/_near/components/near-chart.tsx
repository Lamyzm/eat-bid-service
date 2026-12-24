/** @module 책임: 펼친 점 그림의 자리 — 눈금 이름표, 고른 공고의 띠, canvas, 날짜 축 — 를 놓고, 마우스·손가락·자판으로 공고를 고르게 한다. */
'use client';

import { useCallback, useId, useRef, type CSSProperties, type PointerEvent } from 'react';

import { cn } from '@/shared/lib/cn';
import { Slider } from '@/shared/ui/slider';

import type { Canvas } from '@/app/(workspace)/results/_utils/canvas';
import { dateText, openingDay } from '@/app/(workspace)/results/_utils/kst-text';
import { useCanvas } from '../hooks/use-canvas';
import type { NearPick } from '../hooks/use-near-pick';
import type { FullRow, PlotOrder, PlotScale } from '../utils/full-plot';
import { paintScatter, PLOT_EDGE, type Series } from '../utils/paint-scatter';
import { axisTicks, plotFrame, type AxisUnit } from '../utils/scatter';
import './near-chart.css';

const TICK_GAP: Readonly<Record<AxisUnit, number>> = { day: 8, month: 8, year: 11 };

export function NearChart({
  rows,
  scale,
  shown,
  order,
  unit,
  picked,
  pickedName
}: {
  readonly rows: readonly FullRow[];
  readonly scale: PlotScale;
  readonly shown: ReadonlySet<Series>;
  readonly order: PlotOrder;
  readonly unit: AxisUnit;
  readonly picked: NearPick;
  /** 고른 공고의 학교 이름이다. 아직 읽지 못했으면 null이다. */
  readonly pickedName: string | null;
}) {
  const canvas = useCanvas(
    useCallback(
      (target: Canvas) => paintScatter(target, { rows, scale, shown }),
      [rows, scale, shown]
    )
  );
  const field = useRef<HTMLDivElement>(null);
  const labelId = useId();
  const { index, pick, hover } = picked;
  const day = rows[index] === undefined ? '' : dateText(openingDay(rows[index].openedAt));
  const indexAt = ({ clientX, currentTarget }: PointerEvent<HTMLElement>) => {
    const { left, width } = currentTarget.getBoundingClientRect();
    return Math.floor(((clientX - left) / width) * rows.length);
  };
  return (
    <div data-slot='near-chart' style={{ '--edge': `${PLOT_EDGE}px` } as CSSProperties}>
      <div aria-hidden data-slot='near-scale'>
        {scale.ticks.map(({ gap, label }) => (
          <span
            key={label}
            className={cn(gap === 0 && 'font-bold text-caution')}
            style={{ '--at': plotFrame(1, scale.range).y(gap) / 100 } as CSSProperties}
          >
            {label}
          </span>
        ))}
      </div>
      <div
        data-slot='near-field'
        ref={field}
        style={{ '--count': rows.length, '--picked': index } as CSSProperties}
        onPointerDown={(event) => {
          event.currentTarget.setPointerCapture(event.pointerId);
          pick(indexAt(event));
        }}
        onPointerMove={(event) => {
          if (event.buttons > 0) pick(indexAt(event));
          else if (event.pointerType === 'mouse') hover(indexAt(event));
        }}
        // 누른 다음 화살표로 이웃 공고를 이어 본다. 누르는 순간에는 브라우저가 초점을 옮기므로 뗀 뒤에 준다.
        onPointerUp={() => field.current?.querySelector('input')?.focus({ preventScroll: true })}
        onPointerLeave={() => hover(null)}
      >
        <span aria-hidden data-slot='near-band' />
        <canvas aria-hidden ref={canvas} />
        <span id={labelId} className='sr-only'>
          공고 고르기
        </span>
        <Slider
          aria-labelledby={labelId}
          min={1}
          max={rows.length}
          largeStep={10}
          value={[index + 1]}
          onValueChange={(value) => {
            const [next] = [value].flat();
            if (next !== undefined) pick(next - 1);
          }}
        />
        <span aria-live='polite' className='sr-only'>
          {pickedName === null ? day : `${pickedName} ${day}`}
        </span>
      </div>
      <div aria-hidden data-slot='near-axis'>
        {order === 'near' ? (
          <span>낙찰값에 가까운 공고부터</span>
        ) : (
          axisTicks(rows, unit, TICK_GAP[unit]).map(({ key, label, x }) => (
            <span key={key} style={{ left: `${x}%` }}>
              {label}
            </span>
          ))
        )}
      </div>
    </div>
  );
}
