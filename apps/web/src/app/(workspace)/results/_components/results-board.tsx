/**
 * @module 책임: 결과 두 탭이 함께 쓰는 판 하나 — 판 머리(왼쪽 주소 탭 줄, 오른쪽 수집 머리 자리)와 그 아래 몸 — 를 그린다(확정 시안 core9
 * result.html). 뼈대·실패·빈 화면도 이 판 안에 그려 탭이 어느 상태에서나 같은 자리에 남는다.
 */
import type { ReactNode } from 'react';

import { ResultsTabs } from './results-tabs';

export function ResultsBoard({
  label,
  aside,
  live = false,
  outsidePass = false,
  children
}: {
  /** 판 영역 이름(`내 공고`·`내 지역 최근 30일 낙찰`)이다. */
  readonly label: string;
  /** 판 머리 오른쪽(수집 글·마지막 수집·멈춤)이다. 다른 공고 탭은 수집이 없어 비운다. */
  readonly aside?: ReactNode;
  /** 즉시 반영 영역 표지(`data-live-region`)다. 읽는 중 붙들기가 이 영역 안의 초점을 본다. */
  readonly live?: boolean;
  readonly outsidePass?: boolean;
  readonly children: ReactNode;
}) {
  return (
    <section
      aria-label={label}
      data-slot='results-board'
      data-live-region={live ? '' : undefined}
      data-outside-pass={outsidePass || undefined}
      className='rounded-panel bg-panel px-3 pt-4 pb-2 shadow-panel max-sm:px-1 max-sm:pt-3'
    >
      <div
        data-slot='results-board-head'
        className='flex flex-wrap items-center justify-between gap-x-3 gap-y-2 px-2 max-sm:px-1'
      >
        {/* 탭 줄은 초점 고리 자리로 바깥 여백을 당긴다. 판 머리 폭을 넘지 않게 한 겹 감싼다. */}
        <div className='min-w-0'>
          <ResultsTabs />
        </div>
        {aside}
      </div>
      {children}
    </section>
  );
}
