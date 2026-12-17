/**
 * @module 책임: 지난 낙찰 그림의 범례(이 학교 점·켜고 끄는 지역 다른 공고 점)와 지역 점을 읽는 상태 한 줄을 그린다.
 */
'use client';

import { customerStateCopy } from '@eatbid/state-words';

import { Toggle } from '@/shared/ui/toggle';

import type { AreaPointsState } from '../hooks/use-area-points';

export function PastAwardsLegend({
  schoolName,
  areaName,
  areaOn,
  onAreaChange,
  area
}: {
  readonly schoolName: string;
  /** 참가제한지역을 모르면 null이라 지역 범례를 두지 않는다. */
  readonly areaName: string | null;
  readonly areaOn: boolean;
  readonly onAreaChange: (on: boolean) => void;
  readonly area: AreaPointsState;
}) {
  return (
    <div className='flex flex-wrap items-center gap-x-4 gap-y-1 text-table text-ink-2'>
      <span className='inline-flex items-center gap-1.5'>
        <svg viewBox='0 0 8 8' className='size-2' aria-hidden='true'>
          <circle cx={4} cy={4} r={3.5} className='fill-ink-1' />
        </svg>
        {schoolName}
      </span>
      {areaName === null ? null : (
        <Toggle variant='legend' pressed={areaOn} onPressedChange={onAreaChange}>
          <svg viewBox='0 0 8 8' className='size-2' aria-hidden='true'>
            <circle cx={4} cy={4} r={3} className='fill-panel stroke-ink-3' strokeWidth={1.2} />
          </svg>
          {areaName} 다른 공고
        </Toggle>
      )}
      {area.kind === 'loading' ? (
        <span className='text-ink-3'>{customerStateCopy('loading').title}</span>
      ) : null}
      {area.kind === 'failed' ? (
        <span className='text-ink-3'>
          {customerStateCopy('cell.read-failed', { subject: '지역 공고' }).title}
        </span>
      ) : null}
    </div>
  );
}
