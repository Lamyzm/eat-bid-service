/**
 * @module 책임: 결과 `내 지역 다른 공고`의 답 상자 — `지난 30일 낙찰` 답 숫자(옛 코드 지역뿐이면 `–`와 까닭)와 이 목록으로 무엇을 보는지
 * 지역과 함께 말하는 한 문장 — 을 회색 상자 하나로 그린다(확정 시안 core9의 답 상자). 기간 글은 조건 줄 맨 앞에 둔다.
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
      {/* 숫자만 보고는 이 목록을 왜 보는지 알 수 없었다(2026-12-19 사장님 제보). 답 상자는 이름표·숫자·한 줄이라(ui-words 짧게 쓰기 1)
          설명 줄을 더하지 않고, 지역을 말하던 한 줄이 쓸모까지 한 문장으로 말한다. */}
      {/* 옛 코드 지역뿐이면 볼 공고가 없어 쓸모를 말하지 않고 지역만 남긴다. 참가제한지역은 공고가 나온 곳이 아니라 참가 조건이라
          `…에서`로 받지 않는다(소리 내 읽기 4회차). */}
      <p className='text-label text-pretty text-ink-2'>
        {answer.kind === 'value' ? (
          <>
            참가제한지역이 <b className='font-semibold text-ink-1'>{areas}</b>인 공고 중 내가 안
            넣은 공고를 어느 업체가 몇 %에 낙찰받았는지 볼 수 있어요
          </>
        ) : (
          <>
            참가제한지역 <b className='font-semibold text-ink-1'>{areas}</b>
          </>
        )}
      </p>
    </div>
  );
}
