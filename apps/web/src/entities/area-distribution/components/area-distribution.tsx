/**
 * @module 책임: 하한선 기준 낙찰 값 분포 그림 칸(정한 높이의 그림 틀·가리킨 막대 팁·범위 밖 건수 글·요약 글)을 그린다.
 */
'use client';

import { useState } from 'react';

import { cn } from '@/shared/lib/cn';
import { PlotTooltip } from '@/shared/ui/plot/plot-tooltip';

import { useDistributionChart } from '../hooks/use-distribution-chart';
import {
  binTip,
  type DistributionView,
  distributionSummary,
  overflowNote
} from '../utils/distribution-view';

interface AreaDistributionProps {
  /** 렌더마다 새로 짓지 않는다 — 바뀌면 그림을 새로 만든다. */
  readonly view: DistributionView;
  /** 그림이 말하는 것 한 문장이다(예: `낙찰 값 분포`). 칸 제목과 같아도 된다. */
  readonly label: string;
  /** 그림 높이(px)다. ECharts를 받기 전에도 이 높이를 차지해 아래 칸이 밀리지 않는다(CLS 0). */
  readonly height?: number;
}

export function AreaDistribution({ view, label, height = 270 }: AreaDistributionProps) {
  const [frame, setFrame] = useState<HTMLDivElement | null>(null);
  const { hovered, failed } = useDistributionChart(frame, view);
  const bin = hovered === null ? undefined : view.bins[hovered.index];
  const tip = bin === undefined ? null : binTip(bin, view.total);
  const note = overflowNote(view);
  return (
    <figure className='m-0 min-w-0'>
      {note === null ? null : <p className='mb-1 text-table text-ink-2'>{note}</p>}
      <div
        ref={setFrame}
        role='img'
        aria-label={label}
        className='relative w-full'
        style={{ height }}
      />
      {/* 팁은 키보드로 닿지 않아 같은 사실을 요약 글로 둔다. 그림을 받지 못하면 빈 칸 대신 이 글을 보인다. */}
      <figcaption className={cn(failed ? 'text-table text-ink-2' : 'sr-only')}>
        {distributionSummary(view)}
      </figcaption>
      <PlotTooltip frame={frame} point={hovered}>
        {tip === null ? null : (
          <span className='flex flex-col gap-0.5'>
            <span className='font-semibold text-ink-1'>{tip.title}</span>
            <span>{tip.detail}</span>
          </span>
        )}
      </PlotTooltip>
    </figure>
  );
}
