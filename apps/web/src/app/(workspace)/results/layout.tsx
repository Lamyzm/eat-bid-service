/**
 * @module 책임: 결과 두 탭(`내 공고`·`내 지역 다른 공고`)이 함께 쓰는 흐름 꼴 줄기 틀을 소유한다. 머리 판(제목·기준 줄·보기 탭)은 각 탭이
 * 그린다 — 기준 줄과 `오늘 개찰` 줄이 탭마다 다른 읽기에서 오고, 뼈대·실패 상태도 같은 머리 판 아래에 서야 해서다(시안 R3).
 */
import type { ReactNode } from 'react';

import { PageFrame } from '@/shared/ui/page-frame';

export default function ResultsLayout({ children }: { readonly children: ReactNode }) {
  return (
    <PageFrame
      width='flow'
      streams
      labelledBy='results-title'
      slot='results-screen'
      className='gap-3'
    >
      {children}
    </PageFrame>
  );
}
