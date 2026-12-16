/**
 * @module 책임: 고른 지역의 낙찰 값 그림 칸 — 보기 탭(분포 막대·누적 곡선, 주소 `chart`)과 범례(`낙찰 값`·`내 값` 켜고 끄기) — 을 잇는다.
 * 점을 끄면 그림 모델에서 점만 뺀다. 두 보기는 같은 높이라 탭을 바꿔도 아래 칸이 흔들리지 않는다.
 */
'use client';

import { useQueryState } from 'nuqs';
import { useMemo, useState } from 'react';

import { AreaCumulative } from '@/entities/area-distribution/components/area-cumulative';
import { AreaDistribution } from '@/entities/area-distribution/components/area-distribution';
import type { DistributionView } from '@/entities/area-distribution/utils/distribution-view';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/shared/ui/tabs';
import { Toggle } from '@/shared/ui/toggle';

import { type AreaChartView, areaChartViewParser } from '../utils/chart-view-search';

export function AreaDistributionSlot({
  view,
  marksLabel
}: {
  readonly view: DistributionView;
  /** 점 범례 글 `내 값 25건`이다. */
  readonly marksLabel: string;
}) {
  const [marks, setMarks] = useState(true);
  // 보기는 화면 안에서만 바뀌어 서버를 다시 읽지 않는다(shallow). 뒤로 가기가 탭마다 쌓이지 않게 바꿔 끼운다.
  const [chart, setChart] = useQueryState(
    'chart',
    areaChartViewParser.withOptions({ shallow: true, history: 'replace' })
  );
  // 그림은 모델이 바뀔 때만 새로 그린다 — 렌더마다 새 객체를 만들면 ECharts가 매번 다시 그린다.
  const shown = useMemo(() => (marks ? view : { ...view, marks: [] }), [marks, view]);
  return (
    <Tabs
      value={chart}
      onValueChange={(value: AreaChartView) => void setChart(value)}
      className='flex min-w-0 flex-col gap-1'
    >
      <div className='flex flex-wrap items-center justify-between gap-x-4 gap-y-2'>
        <div className='flex flex-wrap items-center gap-x-4 gap-y-1 text-table text-ink-2'>
          {chart === 'curve' ? (
            <span className='inline-flex items-center gap-1.5'>
              <span aria-hidden className='inline-block h-0.5 w-4 rounded-full bg-ink-2' />그 자리
              이상에서 낙찰된 공고 몫
            </span>
          ) : (
            <span className='inline-flex items-center gap-1.5'>
              <span aria-hidden className='inline-block size-2.5 rounded-badge bg-ink-2' />
              낙찰 값
            </span>
          )}
          {view.marks.length === 0 ? null : (
            <Toggle variant='legend' pressed={marks} onPressedChange={setMarks}>
              <span aria-hidden className='inline-block size-2.5 rounded-full bg-brand' />
              {marksLabel}
            </Toggle>
          )}
        </div>
        <TabsList variant='sm' aria-label='그림 보기'>
          <TabsTrigger value='bars'>분포 막대</TabsTrigger>
          <TabsTrigger value='curve'>누적 곡선</TabsTrigger>
        </TabsList>
      </div>
      {/* 두 보기를 같은 자리에 갈아 끼운다. 숨은 탭의 그림은 그리지 않는다(ECharts를 받지 않는다). */}
      <TabsContent value='bars'>
        <AreaDistribution view={shown} label='낙찰 값 분포' />
      </TabsContent>
      <TabsContent value='curve'>
        <AreaCumulative view={shown} />
      </TabsContent>
    </Tabs>
  );
}
