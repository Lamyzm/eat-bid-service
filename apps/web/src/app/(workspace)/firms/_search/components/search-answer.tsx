/**
 * @module 책임: 업체 찾기의 답 상자 — `‘검색어’ 찾은 업체` 수(화면의 답 숫자), 줄 순서 한 문장, 오늘 찾은 횟수 — 를 그린다.
 */
import { AnswerNumber } from '@/shared/ui/answer-number';

import type { FirmResultsView } from '../utils/present-firm-results';

export function SearchAnswer({
  q,
  results
}: {
  readonly q: string;
  readonly results: FirmResultsView;
}) {
  return (
    <section
      aria-labelledby='firm-search-answer'
      data-slot='firm-search-answer'
      className='flex flex-wrap items-end justify-between gap-x-8 gap-y-2 rounded-summary bg-surface px-panel py-5'
    >
      <div className='grid gap-1'>
        <h2 id='firm-search-answer' className='text-label font-bold text-ink-1'>
          ‘{q}’ 찾은 업체
        </h2>
        <AnswerNumber value={{ kind: 'value', number: results.totalNumber, unit: '곳' }} />
      </div>
      <div className='grid gap-0.5 text-table text-ink-3 md:text-right'>
        <p>이름이 같은 업체를 먼저, 그다음 마지막 투찰이 최근인 순서로 보여요.</p>
        <p>{results.quotaText}</p>
      </div>
    </section>
  );
}
