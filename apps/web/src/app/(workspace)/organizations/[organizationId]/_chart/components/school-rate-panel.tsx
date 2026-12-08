/**
 * @module 책임: 학교 화면의 공고별 낙찰 값 판을 그린다 — 제목, 그래프에 놓인 공고 수와 기간, 투찰률 그래프 부품(#306) 한 장.
 * 값 단위(기초금액 대비 %)는 부품의 세로축이 말하므로 여기서 다시 쓰지 않는다.
 * 그래프 머리 숫자는 부품이 그래프 아래 달 칸을 더해 낸 값을 쓴다(머리와 칸이 어긋나지 않게).
 */
import { RateChart } from '@/entities/rate-chart/components/rate-chart';
import {
  presentRateChart,
  type RateChartInput
} from '@/entities/rate-chart/utils/present-rate-chart';
import { formatCount } from '@/shared/lib/number-format';

export function SchoolRatePanel({
  input,
  windowText
}: {
  readonly input: RateChartInput;
  readonly windowText: string;
}) {
  const { totals } = presentRateChart(input);
  return (
    <section
      aria-labelledby='school-rate-title'
      data-slot='school-rate-panel'
      className='grid gap-2 rounded-panel bg-card px-7 pt-5 pb-4'
    >
      <div className='flex flex-wrap items-baseline gap-x-3 gap-y-1'>
        <h2 id='school-rate-title' className='text-body font-bold'>
          공고별 낙찰 값
        </h2>
        <p className='text-label text-ink-2 tabular-nums'>
          공고 {formatCount(totals.noticeCount)} · {windowText}
        </p>
      </div>
      <RateChart input={input} />
    </section>
  );
}
