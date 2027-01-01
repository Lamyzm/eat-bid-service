/**
 * @module 책임: 도움말과 확장 설치 화면의 바깥 틀 — 머리 아래를 꽉 채우는 높이와, 창에 맞춰 줄고 커지는 크기 단위(`--g`) — 을 소유한다. 두
 * 화면이 같은 틀에 서야 도움말에서 설치 안내로 넘어가도 크기가 달라지지 않는다(#1596).
 */
import type { ReactNode } from 'react';

import { WindowScale } from '@/shared/ui/expand-board/window-scale';
import { PageFrame } from '@/shared/ui/page-frame';

import './guide-screen.css';

export function GuideScreen({
  labelledBy,
  slot,
  children
}: {
  readonly labelledBy: string;
  readonly slot: string;
  readonly children: ReactNode;
}) {
  return (
    <WindowScale data-slot='guide-screen'>
      {/* 색칸이 창 끝까지 가는 화면이라 틀의 여백을 비운다. */}
      <PageFrame width='panels' labelledBy={labelledBy} slot={slot} className='gap-0 p-0 lg:p-0'>
        {children}
      </PageFrame>
    </WindowScale>
  );
}
