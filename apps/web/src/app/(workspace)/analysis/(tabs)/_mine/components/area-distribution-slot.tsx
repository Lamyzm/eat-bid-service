/**
 * @module 책임: 고른 지역의 낙찰 값 그림 칸 — 띠의 보기 분절 단추(분포 막대·누적 곡선, 주소 `chart`)와 그림 안 범례의 `내 값` 켜고 끄기 —
 * 를 잇는다. 점을 끄면 그림 모델에서 점만 뺀다. 두 보기는 같은 범례 줄 수·같은 높이라 보기를 바꿔도 아래 칸이 흔들리지 않는다.
 */
'use client';

import { useQueryState } from 'nuqs';
import { useMemo, useState } from 'react';

import { AreaCumulative } from '@/entities/area-distribution/components/area-cumulative';
import { AreaDistribution } from '@/entities/area-distribution/components/area-distribution';
import type { DistributionView } from '@/entities/area-distribution/utils/distribution-view';
import { PlotBand } from '@/shared/ui/plot/plot-band';
import { PlotSegmented } from '@/shared/ui/plot/plot-segmented';

import { type AreaChartView, areaChartViewParser } from '../utils/chart-view-search';

const VIEWS = [
  { value: 'bars', label: '분포 막대' },
  { value: 'curve', label: '누적 곡선' }
] as const satisfies readonly { value: AreaChartView; label: string }[];

export function AreaDistributionSlot({ view }: { readonly view: DistributionView }) {
  const [pressed, setPressed] = useState(true);
  // 보기는 화면 안에서만 바뀌어 서버를 다시 읽지 않는다(shallow). 뒤로 가기가 보기마다 쌓이지 않게 바꿔 끼운다.
  const [chart, setChart] = useQueryState(
    'chart',
    areaChartViewParser.withOptions({ shallow: true, history: 'replace' })
  );
  // 그림은 모델이 바뀔 때만 새로 그린다 — 렌더마다 새 객체를 만들면 ECharts가 매번 다시 그린다.
  const shown = useMemo(() => (pressed ? view : { ...view, marks: [] }), [pressed, view]);
  const marks =
    view.marks.length === 0
      ? null
      : { count: view.marks.length, pressed, onPressedChange: setPressed };
  return (
    <div className='flex min-w-0 flex-col gap-3'>
      <PlotBand>
        <PlotSegmented
          label='그림 보기'
          value={chart}
          options={VIEWS}
          onValueChange={(next) => void setChart(next)}
        />
      </PlotBand>
      {/* 두 보기를 같은 자리에 갈아 끼운다. 숨은 보기의 그림은 그리지 않는다(ECharts를 받지 않는다). */}
      {chart === 'curve' ? (
        <AreaCumulative view={shown} marks={marks} />
      ) : (
        <AreaDistribution view={shown} label='낙찰 값 분포' marks={marks} />
      )}
    </div>
  );
}
