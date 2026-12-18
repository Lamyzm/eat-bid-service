/**
 * @module 책임: 업체 찾기의 판 하나(제목·찾기 칸 자리와 그 아래 내용 자리)를 그린다. 화면과 불러오는 동안의 뼈대가 같은 판을 써 칸이 같은
 * 자리에 선다(시안 core9 firm-search: 판 하나).
 */
import type { ReactNode } from 'react';

export function SearchBoard({
  form,
  children
}: {
  /** 찾기 칸이다. 뼈대는 같은 높이의 자리만 둔다. */
  readonly form: ReactNode;
  readonly children: ReactNode;
}) {
  return (
    <section
      aria-labelledby='firms-title'
      data-slot='firm-search-board'
      className='grid min-w-0 grid-cols-1 content-start gap-4 rounded-panel bg-panel px-panel pt-4 pb-5 shadow-panel'
    >
      {/* 화면 제목(h1)은 화면 읽개 전용으로 두고 보이는 제목은 판 안에 그린다. 꼴 문법은 틀 안 첫 덩이(이 판)가 위 머리 로고와 한
          세로줄이길 요구하는데, 판 안에 보이는 h1을 두면 판 안쪽 여백만큼 제목이 밀린다(넣을 공고 /work와 같은 꼴, #971). */}
      <h1 id='firms-title' className='sr-only m-0'>
        업체 찾기
      </h1>
      <div className='grid gap-3'>
        <p aria-hidden className='text-heading font-bold text-balance text-ink-1'>
          업체 찾기
        </p>
        {form}
      </div>
      {children}
    </section>
  );
}
