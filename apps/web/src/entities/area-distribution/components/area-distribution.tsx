/**
 * @module 책임: 하한선 기준 낙찰 값 분포 그림 칸(정한 높이의 그림 틀·짚은 막대나 내 점의 팁·범위 밖 건수 글·요약 글)을 그린다. 막대와
 * 점은 마우스로도, 틀에 초점을 둔 뒤 방향키로도 짚는다(screen-system §9.5).
 */
'use client';

import { useState } from 'react';

import { cn } from '@/shared/lib/cn';
import { PlotTooltip } from '@/shared/ui/plot/plot-tooltip';

import { type ChartTarget, useDistributionChart } from '../hooks/use-distribution-chart';
import { stackMarks } from '../utils/distribution-option';
import {
  binTip,
  type DistributionView,
  distributionSummary,
  markTip,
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

function tipOf(
  view: DistributionView,
  target: ChartTarget | null
): { title: string; lines: readonly string[] } | null {
  if (target === null) return null;
  if (target.kind === 'bin') {
    const bin = view.bins[target.index];
    if (bin === undefined) return null;
    const tip = binTip(bin, view.total);
    return { title: tip.title, lines: [tip.detail] };
  }
  const mark = view.marks[target.index];
  const sharing = stackMarks(view)[target.index]?.sharing ?? 1;
  return mark === undefined ? null : markTip(mark, sharing);
}

export function AreaDistribution({ view, label, height = 270 }: AreaDistributionProps) {
  const [frame, setFrame] = useState<HTMLDivElement | null>(null);
  const { active, failed, onKeyDown, onBlur } = useDistributionChart(frame, view);
  const tip = tipOf(view, active);
  const note = overflowNote(view);
  return (
    <figure className='m-0 min-w-0'>
      {note === null ? null : <p className='mb-1 text-table text-ink-2'>{note}</p>}
      {/* 틀에 초점을 두면 방향키로 막대·점을 하나씩 짚고, 짚은 것의 글을 낭독기가 읽는다(§9.5). 학교 점 그림의 `<g tabIndex>`와 같은 꼴이다. */}
      {/* oxlint-disable-next-line jsx-a11y/no-noninteractive-element-interactions -- 그림 틀이 방향키로 막대·점을 짚는 자리라 키 사건을 받는다 */}
      <div
        ref={setFrame}
        role='group'
        aria-roledescription='그래프'
        aria-label={`${label} 그래프예요. 방향키로 막대와 점을 하나씩 읽을 수 있어요`}
        // oxlint-disable-next-line jsx-a11y/no-noninteractive-tabindex -- 마우스 팁과 같은 글을 키보드로도 읽게 그림 틀이 초점을 받는다(§9.5)
        tabIndex={0}
        onKeyDown={onKeyDown}
        onBlur={onBlur}
        className={cn(
          'relative w-full cursor-crosshair rounded-chip outline-none',
          'focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-offset-2 focus-visible:ring-offset-panel'
        )}
        style={{ height }}
      />
      <p className='sr-only' aria-live='polite'>
        {tip === null ? '' : [tip.title, ...tip.lines].join(', ')}
      </p>
      {/* 그림의 사실은 요약 글로도 둔다. 그림을 받지 못하면 빈 칸 대신 이 글을 보인다. */}
      <figcaption className={cn(failed ? 'text-table text-ink-2' : 'sr-only')}>
        {distributionSummary(view)}
      </figcaption>
      <PlotTooltip frame={frame} point={active}>
        {tip === null ? null : (
          <span className='flex flex-col gap-0.5 tabular-nums'>
            <span className='font-semibold text-ink-1'>{tip.title}</span>
            {tip.lines.map((line) => (
              <span key={line}>{line}</span>
            ))}
          </span>
        )}
      </PlotTooltip>
    </figure>
  );
}
