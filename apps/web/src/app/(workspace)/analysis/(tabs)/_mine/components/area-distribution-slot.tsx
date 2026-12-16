/**
 * @module 책임: 고른 지역의 낙찰 값 분포 그림과 범례(`낙찰 값`·`우리 사업장이 넣은 값` 켜고 끄기)를 잇는다. 점을 끄면 그림 모델에서 점만 뺀다.
 */
'use client';

import { useMemo, useState } from 'react';

import { AreaDistribution } from '@/entities/area-distribution/components/area-distribution';
import type { DistributionView } from '@/entities/area-distribution/utils/distribution-view';
import { Toggle } from '@/shared/ui/toggle';

export function AreaDistributionSlot({
  view,
  marksLabel
}: {
  readonly view: DistributionView;
  /** 점 범례 글 `우리 사업장이 넣은 값 25건`이다. */
  readonly marksLabel: string;
}) {
  const [marks, setMarks] = useState(true);
  // 그림은 모델이 바뀔 때만 새로 그린다 — 렌더마다 새 객체를 만들면 ECharts가 매번 다시 그린다.
  const shown = useMemo(() => (marks ? view : { ...view, marks: [] }), [marks, view]);
  return (
    <div className='flex min-w-0 flex-col gap-1'>
      <div className='flex flex-wrap items-center gap-x-4 gap-y-1 text-table text-ink-2'>
        <span className='inline-flex items-center gap-1.5'>
          <span aria-hidden className='inline-block size-2.5 rounded-badge bg-ink-2' />
          낙찰 값
        </span>
        {view.marks.length === 0 ? null : (
          <Toggle variant='legend' pressed={marks} onPressedChange={setMarks}>
            <span
              aria-hidden
              className='inline-block size-2.5 rounded-full ring-2 ring-ink-1 ring-inset'
            />
            {marksLabel}
          </Toggle>
        )}
      </div>
      <AreaDistribution view={shown} label='낙찰 값 분포' />
    </div>
  );
}
