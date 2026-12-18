/**
 * @module 책임: 결과 두 탭(`내 공고`·`내 지역 다른 공고`)이 함께 쓰는 틀 — 흐름 꼴 줄기 틀과 숨은 제목 — 을 소유한다. 탭 줄은 판 머리에
 * 들어가 수집 글·멈춤과 한 줄에 서므로(확정 시안 core9 result.html) 각 탭의 판(`ResultsBoard`)이 그린다.
 */
import type { ReactNode } from 'react';

import { PageFrame } from '@/shared/ui/page-frame';

export default function ResultsLayout({ children }: { readonly children: ReactNode }) {
  return (
    <PageFrame width='flow' streams labelledBy='results-title' slot='results-screen' className='gap-4'>
      {/* 제목은 위 메뉴의 `결과`가 보이므로 눈에는 숨기고 낭독기에만 둔다(시안 result.html). 숨은 글의 -1px 여백을 지워 로고와 한 세로줄이다. */}
      <h1 id='results-title' className='sr-only m-0'>
        결과
      </h1>
      {children}
    </PageFrame>
  );
}
