/**
 * @module 책임: `/results` 아래 두 화면의 틀을 나눈다. 결과는 펼침판이 틀과 제목을 스스로 갖고, `내 지역 최근 30일 낙찰`(`/results/others`)은 흐름 꼴 줄기 틀과 숨은
 * 제목을 이 파일에서 받는다. 옛 화면을 걷을 때(#1185) 이 파일과 `layout.tsx`를 함께 지운다.
 */
'use client';

import { useSelectedLayoutSegment } from 'next/navigation';
import type { ReactNode } from 'react';

import { PageFrame } from '@/shared/ui/page-frame';

export function ResultsFrame({ children }: { readonly children: ReactNode }) {
  if (useSelectedLayoutSegment() !== 'others') return children;
  return (
    <PageFrame
      width='flow'
      streams
      labelledBy='results-title'
      slot='results-screen'
      className='gap-4'
    >
      {/* 제목은 위 메뉴의 `결과`가 보이므로 눈에는 숨기고 낭독기에만 둔다(시안 result.html). 숨은 글의 -1px 여백을 지워 로고와 한 세로줄이다. */}
      <h1 id='results-title' className='sr-only m-0'>
        결과
      </h1>
      {children}
    </PageFrame>
  );
}
