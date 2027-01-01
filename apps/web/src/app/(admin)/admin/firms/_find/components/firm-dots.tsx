/**
 * @module 책임: 고른 곳의 업체를 점 하나씩으로 그린 그림의 범례와 축 이름을 놓고, 점과 표시를 겹친다. 가로는 투찰 수, 세로는 참여 업체 평균을 100%로 본
 * 낙찰이다(#1676).
 */
'use client';

import { useMemo, useState } from 'react';

import type { OperatorFirmListRule } from '@/api/operator';
import { formatCount } from '@/shared/lib/number-format';
import { PlotFrame } from '@/shared/ui/plot/plot-frame';

import { DOT_PLOT_MIN_HEIGHT, isPlotted, type BidAxis } from '../utils/dot-plot';
import type { FindView } from '../utils/find-view';
import { GROUP_NAME } from '../utils/rule-text';
import { DotCanvas } from './dot-canvas';
import { DotMarks } from './dot-marks';

interface FirmDotsProps {
  readonly view: FindView;
  readonly axis: BidAxis;
  readonly rule: OperatorFirmListRule | null;
  readonly periodName: string;
  /** 그림 아래에 보이는 업체다. */
  readonly pinnedId: string | null;
  readonly onPin: (id: string) => void;
}

export function FirmDots({ view, axis, rule, periodName, pinnedId, onPin }: FirmDotsProps) {
  const [frame, setFrame] = useState<HTMLDivElement | null>(null);
  const { scope, group, listed } = view;
  const input = useMemo(() => ({ rows: scope, axis, group, rule }), [scope, axis, group, rule]);
  const unplotted = scope.length - scope.filter(isPlotted).length;
  const groupText = `${GROUP_NAME[group]} ${formatCount(listed.length, '곳')}`;
  return (
    <div className='grid grid-cols-[minmax(0,1fr)] gap-1 px-5 pb-3 @max-2xl/panel:px-4'>
      <p className='flex flex-wrap items-center gap-x-4 gap-y-1 text-label text-ink-2 tabular-nums'>
        <DotKey className='fill-brand-strong'>{groupText}</DotKey>
        {group === 'all' ? null : (
          <DotKey className='fill-ink-5'>
            그 밖의 업체 {formatCount(scope.length - listed.length, '곳')}
          </DotKey>
        )}
        <span className='flex items-center gap-1.5'>
          <span aria-hidden className='h-0.5 w-4 bg-ink-4' />
          참여 업체 평균
        </span>
        <span className='ms-auto'>세로: 참여 업체 평균 대비 낙찰</span>
      </p>
      {/* 1366×768에서 고른 업체 한 줄까지 한눈에 들어오는 높이다. 넓은 판에서만 키운다. */}
      <div className='flex h-66 flex-col @4xl/panel:h-96'>
        <PlotFrame
          height={DOT_PLOT_MIN_HEIGHT}
          fill
          label={`업체마다 점 하나예요. 가로는 ${periodName} 투찰 수, 세로는 참여 업체 평균을 100%로 본 낙찰이에요. 전체 표에 같은 수가 있어요.`}
          onFrame={setFrame}
          svgProps={{ role: 'group' }}
          renderBackground={(width, height) => (
            <DotCanvas input={input} width={width} height={height} />
          )}
        >
          {(width, height) => (
            <DotMarks
              input={input}
              width={width}
              height={height}
              frame={frame}
              pinnedId={pinnedId}
              onPin={onPin}
            />
          )}
        </PlotFrame>
      </div>
      <p className='text-center text-label text-ink-2'>{periodName} 투찰 수</p>
      {unplotted === 0 ? null : (
        <p className='text-label text-ink-2 tabular-nums'>
          평균과 비교할 수 없는 {formatCount(unplotted, '곳')}은 그래프에서 뺐어요
        </p>
      )}
    </div>
  );
}

function DotKey({
  className,
  children
}: {
  readonly className: string;
  readonly children: React.ReactNode;
}) {
  return (
    <span className='flex items-center gap-1.5'>
      <svg aria-hidden viewBox='0 0 2 2' className='size-2.75'>
        <circle cx={1} cy={1} r={1} className={className} />
      </svg>
      <span>{children}</span>
    </span>
  );
}
