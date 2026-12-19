/**
 * @module 책임: 결과 `내 지역 다른 공고`의 답 상자 — `지난 30일 낙찰` 답 숫자(옛 코드 지역뿐이면 `–`와 까닭)와 내 지역 줄, 이 목록으로 무엇을
 * 보는지 말하는 한 문장 — 을 회색 상자 하나로 그린다(확정 시안 core9의 답 상자와 오른쪽 `note` 자리). 기간 글은 조건 줄 맨 앞에 둔다.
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
      className='mx-2 mt-3 flex flex-wrap items-end justify-between gap-x-10 gap-y-2 rounded-summary bg-surface px-5 py-4 max-sm:mx-1 max-sm:mt-2 max-sm:px-4 max-sm:py-3'
    >
      <div className='flex flex-col gap-0.5'>
        <p className='text-label font-semibold text-ink-1'>
          {subject === null ? '지난 30일 낙찰' : `${subject} · 지난 30일 낙찰`}
        </p>
        <AnswerNumber value={answer} />
        <p className='text-label text-ink-2'>
          참가제한지역 <b className='font-semibold text-ink-1'>{areas}</b>
        </p>
      </div>
      {/* 숫자만 보고는 이 목록을 왜 보는지 알 수 없다(2026-12-19 사장님 제보). 쓸모를 한 문장으로 말한다. */}
      <p data-slot='results-hero-note' className='text-label text-ink-2'>
        내가 안 넣은 공고는 누가 몇 %에 가져갔는지 확인해 보세요
      </p>
    </div>
  );
}
