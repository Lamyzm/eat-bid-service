/** @module 책임: 상세 판 위의 화면 머리 한 줄(학교 이름과 공고 사실)을 그린다. 판이 머리 아래 남은 높이를 쓰는지 보기 위한 표본이다. */
import { formatWon } from '@/shared/lib/number-format';

export function DetailHead() {
  return (
    <header className='flex min-h-12 flex-wrap items-center gap-x-4 gap-y-1 pb-2'>
      <h1 className='text-title font-extrabold tracking-tight'>늘봄중학교</h1>
      <p className='flex flex-wrap gap-x-4 text-control text-ink-2 tabular-nums'>
        <span>육류</span>
        <span>11월 20일 금요일 11:00 개찰</span>
        <span>기초금액 {formatWon('8578730')}</span>
        <span>하한율 90%</span>
      </p>
    </header>
  );
}
