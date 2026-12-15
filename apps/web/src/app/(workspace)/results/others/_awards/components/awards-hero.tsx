/**
 * @module 책임: 결과 `내 지역 다른 공고`의 답 상자 — `지난 30일 낙찰` 답 숫자와 내 지역·기간 줄 — 을 그린다.
 */
import { AnswerNumber } from '@/shared/ui/answer-number';

export function AwardsHero({
  total,
  areas,
  period
}: {
  readonly total: string;
  readonly areas: string;
  readonly period: string;
}) {
  return (
    <div className='mx-2 mt-1 flex flex-wrap items-end justify-between gap-x-10 gap-y-2 rounded-summary bg-surface px-5 py-4 max-sm:mx-1 max-sm:px-4'>
      <div className='flex min-w-0 flex-col gap-0.5'>
        <p className='text-label font-semibold text-ink-1'>지난 30일 낙찰</p>
        <AnswerNumber value={{ kind: 'value', number: total, unit: '건' }} />
        <p className='text-label text-ink-2'>
          참가제한지역 <b className='font-semibold text-ink-1'>{areas}</b> · 내가 안 넣은 공고
        </p>
      </div>
      <p className='text-table text-ink-3 tabular-nums'>{period}</p>
    </div>
  );
}
