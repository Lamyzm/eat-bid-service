/**
 * @module 책임: 결과 `내 지역 다른 공고`의 답 상자 — `지난 30일 낙찰` 답 숫자(옛 코드 지역뿐이면 `–`와 까닭)와 내 지역 줄, 이 목록으로 무엇을
 * 보는지 말하는 한 문장 — 을 회색 상자 하나로 그린다(확정 시안 core9의 답 상자). 기간 글은 조건 줄 맨 앞에 둔다.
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
        참가제한지역 <b className='font-semibold text-ink-1'>{areas}</b>
      </p>
      {/* 숫자만 보고는 이 목록을 왜 보는지 알 수 없다(2026-12-19 사장님 제보). 눈이 내려가다 멈추는 지역 줄 바로 아래에 쓸모를 한 문장으로 둔다. */}
      <p data-slot='results-hero-note' className='text-label text-ink-2'>
        넣지 않은 공고가 누구에게 몇 %에 낙찰됐는지 볼 수 있어요
      </p>
    </div>
  );
}
