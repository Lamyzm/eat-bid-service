/**
 * @module 책임: 결과 두 탭(`내 공고`·`내 지역 다른 공고`)이 함께 쓰는 틀 — 흐름 꼴 줄기 틀·숨은 제목·주소 탭 줄 — 을 소유한다. 탭을 바꿔도
 * 이 틀은 다시 그리지 않고 아래 탭 몸만 바뀐다(04-results §4.1).
 */
import type { ReactNode } from 'react';

import { PageFrame } from '@/shared/ui/page-frame';

import { ResultsTabs } from './_components/results-tabs';

export default function ResultsLayout({ children }: { readonly children: ReactNode }) {
  return (
    <PageFrame width='flow' streams labelledBy='results-title' slot='results-screen' className='gap-4'>
      {/* 제목은 위 메뉴의 `결과`가 보이므로 눈에는 숨기고 낭독기에만 둔다(시안 result.html). 숨은 글의 -1px 여백을 지워 로고와 한 세로줄이다. */}
      <h1 id='results-title' className='sr-only m-0'>
        결과
      </h1>
      {/* 탭 줄은 초점 고리 자리로 바깥 여백을 4씩 당긴다. 틀의 한 줄 폭을 넘지 않게 한 겹 감싼다. */}
      <div className='min-w-0'>
        <ResultsTabs />
      </div>
      {children}
    </PageFrame>
  );
}
