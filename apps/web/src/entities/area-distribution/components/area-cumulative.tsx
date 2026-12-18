/**
 * @module 책임: 하한선 기준 낙찰 값 누적 곡선 칸 — 그림 위 범례(짚은 마디·내 점의 값)·정한 높이의 그림 틀·가로축 이름·숨은 요약 — 을 묶고 짚은
 * 자리를 쥔다. SVG 층은 `area-cumulative-layers`가 그린다. 넓은 판에서는 2:1로 커지고 크게 보기 판에서는 남은 자리를 채워 확대한 범위로
 * 그린다. 분포 막대와 같은 범례 칸 높이·같은 그림 높이라 보기를 바꿔도 아래 칸이 흔들리지 않는다(screen-system §9.5·§9.6).
 */
'use client';

import { useMemo, useState } from 'react';

import { cn } from '@/shared/lib/cn';
import { PlotFrame } from '@/shared/ui/plot/plot-frame';
import { PlotLegend } from '@/shared/ui/plot/plot-legend';
import { pickedLegend } from '@/shared/ui/plot/plot-legend-layout';
import { useZoomDragging } from '@/shared/ui/plot/zoom-layer';

import type { CumulativeTarget } from '../utils/cumulative-plot';
import { cumulativeSteps, cumulativeSummary } from '../utils/cumulative-view';
import {
  AREA_LEGEND_ONE_LINE_FROM,
  areaLegendEntries,
  legendRowsOf,
  markPicked,
  type MarksToggle,
  stepPicked
} from '../utils/distribution-legend';
import type { DistributionView } from '../utils/distribution-view';
import { CumulativeLayers } from './area-cumulative-layers';

export function AreaCumulative({
  view,
  marks,
  height = 270,
  fill = false,
  grow = true,
  domain
}: {
  readonly view: DistributionView;
  /** 범례의 `내 값` 줄 켜고 끄기다. 점이 없으면 null이다. */
  readonly marks: MarksToggle | null;
  /** 그림 틀의 최소 높이다(범례 칸은 그 위에 따로 선다). 분포 막대와 같다 — 보기를 바꿔도 아래 칸이 밀리지 않는다. */
  readonly height?: number;
  /** 크게 보기 판에서 남은 세로 자리를 채운다. `height`는 그때 최소 높이다. */
  readonly fill?: boolean;
  /** 넓은 판에서 2:1로 커질지다. 분포 막대와 같은 값을 받아야 보기를 바꿔도 아래 칸이 흔들리지 않는다. */
  readonly grow?: boolean;
  /** 크게 보기에서 확대한 가로 범위(하한선 위 %p)다. 비우면 표시 모델의 축 그대로다. */
  readonly domain?: readonly [number, number];
}) {
  const [frame, setFrame] = useState<HTMLDivElement | null>(null);
  const [active, setActive] = useState<CumulativeTarget | null>(null);
  // 확대 범위가 바뀌면 짚은 자리의 좌표가 옛 범위 것이라 놓는다(그리는 중에 알아채 한 번에 바꾼다).
  const domainKey = domain === undefined ? '' : `${domain[0]}|${domain[1]}`;
  const [shownDomain, setShownDomain] = useState(domainKey);
  if (shownDomain !== domainKey) {
    setShownDomain(domainKey);
    setActive(null);
  }
  const steps = useMemo(() => cumulativeSteps(view), [view]);
  const entries = areaLegendEntries(view, 'curve', marks?.count ?? view.marks.length);
  const pickedStep = active?.kind === 'step' ? steps[active.index] : undefined;
  const pickedMark = active?.kind === 'mark' ? view.marks[active.index] : undefined;
  // 옆으로 끄는 동안 범례는 기본 값에 머문다 — 포인터가 지나는 막대 값이 범례에서 깜빡이면 고르는 범위 글과 다툰다.
  const dragging = useZoomDragging();
  const picked =
    pickedStep !== undefined
      ? stepPicked(pickedStep, view.total)
      : pickedMark !== undefined
        ? markPicked(pickedMark)
        : null;
  return (
    <figure
      className={cn(
        'm-0 min-w-0 gap-1',
        fill ? 'flex min-h-0 flex-1 flex-col' : 'grid grid-cols-1'
      )}
    >
      {/* 범례 칸은 분포 막대와 같은 높이 단계라 보기를 바꿔도 그림이 흔들리지 않는다. 세로축 이름은 칸 끝에 둔다(§9.6). */}
      <PlotLegend
        label='누적 곡선 범례'
        axis='이 값 이상 낙찰 비율'
        oneLineFrom={AREA_LEGEND_ONE_LINE_FROM}
        rows={legendRowsOf(pickedLegend(entries, dragging ? null : picked), marks)}
      />
      <div className={cn('relative', fill && 'flex min-h-0 flex-1 flex-col')}>
        {/* 넓은 판에서는 분포 막대와 같은 2:1 꼴로 커진다 — 2560 화면에서 곡선이 납작하게 눌리지 않는다(§9.6). */}
        <PlotFrame
          height={height}
          grow={grow && !fill}
          fill={fill}
          label='낙찰 값 누적 곡선'
          onFrame={setFrame}
          svgProps={{ role: 'group' }}
        >
          {(width, frameHeight) => (
            <CumulativeLayers
              width={width}
              height={frameHeight}
              view={view}
              frame={frame}
              active={active}
              setActive={setActive}
              domain={domain}
            />
          )}
        </PlotFrame>
      </div>
      <p aria-hidden='true' className='text-center text-label text-ink-3'>
        하한선보다 높은 정도(%p)
      </p>
      <figcaption className='sr-only'>{cumulativeSummary(view, steps)}</figcaption>
    </figure>
  );
}
