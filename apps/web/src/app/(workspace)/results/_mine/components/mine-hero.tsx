/**
 * @module 책임: 결과 `내 공고`의 답 상자 — `N월 낙찰` 이름표, 답 숫자, 그 달 한 줄 요약(넣은 공고·하한 위·하한미달) — 를 회색 상자 하나로
 * 그린다(확정 시안 core9 result.html).
 */
import { AnswerNumber } from '@/shared/ui/answer-number';

import type { MineHeadView } from '../utils/present-mine-head';

export function MineHero({
  head,
  subject
}: {
  readonly head: MineHeadView;
  /** 사업장 하나를 골랐으면 그 사업장의 짧은 이름이다. 이름표 앞에 붙여 누구의 숫자인지 말한다(core9 `사업장 5 · 11월 낙찰`). */
  readonly subject: string | null;
}) {
  return (
    <div
      data-slot='results-hero'
      className='mx-2 mt-3 flex flex-col gap-0.5 rounded-summary bg-surface px-5 py-4 max-sm:mx-1 max-sm:mt-2 max-sm:px-4 max-sm:py-3'
    >
      <p className='text-label font-semibold text-ink-1'>
        {subject === null ? head.heroLabel : `${subject} · ${head.heroLabel}`}
      </p>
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
  );
}
