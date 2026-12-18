/**
 * @module 책임: 결과 `내 지역 다른 공고`의 답 상자 — `지난 30일 낙찰` 답 숫자(옛 코드 지역뿐이면 `–`와 까닭)와 내 지역 줄 — 을 회색 상자
 * 하나로 그린다(확정 시안 core9). 기간 글은 조건 줄 맨 앞에 둔다.
 */
import { AnswerNumber, type AnswerNumberView } from '@/shared/ui/answer-number';

export function AwardsHero({
  answer,
  areas,
  subject
}: {
  readonly answer: AnswerNumberView;
  readonly areas: string;
  /** 사업장 하나를 골랐으면 그 사업장의 짧은 이름이다(core9 `사업장 8 · 지난 30일 낙찰`). */
  readonly subject: string | null;
}) {
  return (
    <div
      data-slot='results-hero'
      className='mx-2 mt-3 flex flex-col gap-0.5 rounded-summary bg-surface px-5 py-4 max-sm:mx-1 max-sm:mt-2 max-sm:px-4 max-sm:py-3'
    >
      <p className='text-label font-semibold text-ink-1'>
        {subject === null ? '지난 30일 낙찰' : `${subject} · 지난 30일 낙찰`}
      </p>
      <AnswerNumber value={answer} />
      <p className='text-label text-ink-2'>
        참가제한지역 <b className='font-semibold text-ink-1'>{areas}</b> · 내가 안 넣은 공고
      </p>
    </div>
  );
}
