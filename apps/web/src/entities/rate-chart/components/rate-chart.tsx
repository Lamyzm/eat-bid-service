/**
 * @module 책임: 학교·심화 분석·공고 상세가 함께 쓰는 투찰률 그래프 한 장(범례·그림·값 표)을 낸다. 판·제목·기간 고르개는 부르는 화면이
 * 소유하고, 이 부품은 받은 공고 줄만 그린다.
 *
 * 머리 숫자는 `presentRateChart(...).totals`를 쓴다 — 그래프 아래 달 칸을 더한 값이라 머리와 칸이 어긋나지 않는다.
 */
import { presentRateChart, type RateChartInput } from '../utils/present-rate-chart';
import { RateChartLegend } from './rate-chart-legend';
import { RateChartPlot } from './rate-chart-plot';
import { RateValueTable } from './rate-value-table';

export function RateChart({ input }: { readonly input: RateChartInput }) {
  const view = presentRateChart(input);
  return (
    <div data-slot='rate-chart' className='flex flex-col gap-1'>
      <RateChartLegend items={view.legend} />
      <RateChartPlot view={view} />
      <RateValueTable view={view} />
    </div>
  );
}
