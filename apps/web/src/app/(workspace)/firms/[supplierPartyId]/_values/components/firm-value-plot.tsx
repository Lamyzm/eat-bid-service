/**
 * @module 책임: 이 업체가 넣은 값 판 — 범례(낙찰·하한 위·하한미달 건수), 띠 끝 크게 보기, 화면 안 점 그림, 요약 한 줄 — 을 학교 지난 공고 그림과
 * 같은 문법으로 놓는다. 공고가 5건 아래면 그림을 빼고 한 줄로 말한다(06 §6.3).
 */
'use client';

import { formatCount } from '@/shared/lib/number-format';
import { PlotBand } from '@/shared/ui/plot/plot-band';

import type { FirmValuesView } from '@/app/(workspace)/firms/[supplierPartyId]/_values/utils/present-firm-values';
import { FirmValueCanvas } from './firm-value-canvas';
import { FirmValueExpand } from './firm-value-expand';

/**
 * 범례다. 공용 범례 표지에는 빨강 점이 없어(차트 판 표지는 회색 계열과 내 점 파랑뿐) 그림 점과 같은 꼴을 여기서 그린다 — 범례 표지와 그림 점이
 * 다르면 하한미달을 범례로 찾을 수 없다.
 */
const LEGEND = [
  { id: 'awarded', name: '낙찰', r: 4.5, className: 'fill-ink-1' },
  { id: 'above', name: '하한 위', r: 3, className: 'fill-ink-3' },
  { id: 'below', name: '하한미달', r: 3, className: 'fill-danger' }
] as const;

function ValueLegend({ view }: { readonly view: FirmValuesView }) {
  return (
    <ul aria-label='넣은 값 범례' className='flex flex-wrap gap-x-4 gap-y-1 text-table text-ink-2'>
      {LEGEND.map((entry) => (
        <li key={entry.id} className='flex items-center gap-1.5'>
          <svg aria-hidden width='10' height='10'>
            <circle cx='5' cy='5' r={entry.r} className={entry.className} />
          </svg>
          {entry.name}
          <span className='font-semibold text-ink-1 tabular-nums'>
            {formatCount(view.counts[entry.id])}
          </span>
        </li>
      ))}
    </ul>
  );
}

export function FirmValuePlot({
  view,
  firmName,
  today
}: {
  readonly view: FirmValuesView;
  readonly firmName: string;
  readonly today: string;
}) {
  return (
    <section
      aria-labelledby='firm-values-title'
      data-slot='firm-values'
      className='grid min-w-0 grid-cols-1 content-start gap-3 rounded-panel bg-panel px-panel py-5 shadow-panel'
    >
      <div className='flex items-baseline justify-between gap-3'>
        <h2 id='firm-values-title' className='text-label font-bold text-ink-1'>
          넣은 값
        </h2>
        <span className='text-table text-ink-3'>하한선보다 %p</span>
      </div>
      {view.tooFew ? (
        <p className='text-table text-ink-3'>넣은 공고가 5건이 안 돼서 표로만 보여요.</p>
      ) : (
        <>
          <PlotBand end={<FirmValueExpand firmName={firmName} view={view} today={today} />} />
          <div className='grid min-w-0 grid-cols-1 gap-1'>
            <ValueLegend view={view} />
            <FirmValueCanvas view={view} from={view.from} to={view.to} />
          </div>
          <p className='text-table text-ink-3'>
            {view.summary}
            {view.outside === 0 ? '' : `. 그림 밖 ${formatCount(view.outside)}`}
          </p>
        </>
      )}
    </section>
  );
}
