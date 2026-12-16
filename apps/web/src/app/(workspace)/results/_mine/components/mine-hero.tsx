/**
 * @module 책임: 결과 `내 공고`의 답 상자 — 왼쪽 `N월 낙찰` 답 숫자와 그 달 한 줄 요약, 오른쪽 오늘 개찰 띠 자리 — 를 그린다. 띠가 상자의
 * 남는 폭을 채워 넓은 창에서도 상자 안 오른쪽이 비지 않는다(#973이 남긴 빈칸).
 */
import type { ReactNode } from 'react';

import { AnswerNumber } from '@/shared/ui/answer-number';

import type { MineHeadView } from '../utils/present-mine-head';

export function MineHero({ head, band }: { readonly head: MineHeadView; readonly band: ReactNode }) {
  return (
    <div className='mx-2 mt-1 flex flex-wrap items-stretch gap-x-10 gap-y-4 rounded-summary bg-surface px-5 py-4 max-sm:mx-1 max-sm:px-4'>
      <div className='flex min-w-0 flex-col justify-end gap-0.5 max-sm:basis-full'>
        <p className='text-label font-semibold text-ink-1'>{head.heroLabel}</p>
        <AnswerNumber value={{ kind: 'value', number: head.won, unit: '건' }} />
        <p className='text-label text-ink-2'>
          {head.line.map((entry, index) => (
            <span key={entry.label}>
              {index === 0 ? '' : ' · '}
              {entry.label} <b className='font-semibold text-ink-1'>{entry.count}</b>
            </span>
          ))}
        </p>
      </div>
      {band}
    </div>
  );
}
