/**
 * @module 책임: 업체 찾기의 답 상자 — `‘검색어’ 찾은 업체` 수(화면의 답 숫자)와 줄 순서 한 문장 — 를 판 안 회색 상자로 그린다(시안 core9
 * firm-search). 수는 조건을 걸었으면 그 조건에 남은 업체 수다.
 */
import { groupDigits } from '@/shared/lib/number-format';
import { AnswerNumber } from '@/shared/ui/answer-number';

export function SearchAnswer({ q, count }: { readonly q: string; readonly count: number }) {
  return (
    <section
      aria-labelledby='firm-search-answer'
      data-slot='firm-search-answer'
      className='flex flex-wrap items-end justify-between gap-x-10 gap-y-2 rounded-summary bg-surface px-5 py-4'
    >
      <div className='grid gap-1'>
        <h2 id='firm-search-answer' className='text-label font-bold text-ink-1'>
          ‘{q}’ 찾은 업체
        </h2>
        <AnswerNumber value={{ kind: 'value', number: groupDigits(count), unit: '곳' }} />
      </div>
      <p className='max-w-xl text-label text-ink-2'>
        이름이 같은 업체를 먼저, 그다음 마지막 투찰이 최근인 순서로 보여요.
      </p>
    </section>
  );
}
