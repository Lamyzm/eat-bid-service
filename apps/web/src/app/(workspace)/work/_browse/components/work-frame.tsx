/**
 * @module 책임: 넣을 공고 화면과 뼈대가 함께 쓰는 틀(넓은 화면 틀·숨은 제목·운영자 업체 막대·둘러보기 줄·본문)을 소유한다. 제목은 위 메뉴의
 * `넣을 공고`가 보이므로 눈에는 숨기고 낭독기에만 둔다(시안 work.html).
 */
import type { ReactNode } from 'react';

import { PageFrame } from '@/shared/ui/page-frame';

export function WorkFrame({
  tools = null,
  line = null,
  children
}: {
  /** 운영자 업체 막대다. 운영자가 아니면 없다. */
  readonly tools?: ReactNode;
  /** 업체 하나를 둘러보는 중일 때만 서는 한 줄이다. */
  readonly line?: ReactNode;
  readonly children: ReactNode;
}) {
  return (
    // 폭은 흐름 꼴 1360 + 줄기(screen-system §4, 2026-12-16 사장님 확정 꼴 문법 — 시안 core9의 wide 1760을 대체). 위 여백은 시안처럼
    // 머리 바로 아래 8이다(머리 52 + 8 = 시안 머리 60 자리).
    <PageFrame
      width='flow'
      streams
      labelledBy='work-title'
      slot='work-screen'
      className='gap-4 pt-2 lg:pt-2'
    >
      {/* 숨은 글의 -1px 여백을 지워 숨은 제목도 로고와 같은 세로줄(#305)에 선다. */}
      <h1 id='work-title' className='sr-only m-0'>
        넣을 공고
      </h1>
      {tools}
      {line}
      {children}
    </PageFrame>
  );
}
