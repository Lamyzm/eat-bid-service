/**
 * @module 책임: 결과 `내 지역 다른 공고`의 답 상자 — `지난 30일 낙찰` 답 숫자와 내 지역 줄 — 을 회색 상자 하나로 그린다(확정 시안 core9).
 * 기간 글은 아래 조건 줄 맨 앞에 둔다.
 */
import { AnswerNumber } from '@/shared/ui/answer-number';

export function AwardsHero({ total, areas }: { readonly total: string; readonly areas: string }) {
  return (
    <div className='mx-2 mt-3 flex flex-col gap-0.5 rounded-summary bg-surface px-5 py-4 max-sm:mx-1 max-sm:mt-2 max-sm:px-4 max-sm:py-3'>
      <p className='text-label font-semibold text-ink-1'>지난 30일 낙찰</p>
      <AnswerNumber value={{ kind: 'value', number: total, unit: '건' }} />
      <p className='text-label text-ink-2'>
        참가제한지역 <b className='font-semibold text-ink-1'>{areas}</b> · 내가 안 넣은 공고
      </p>
    </div>
  );
}
