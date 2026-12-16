/**
 * @module 책임: 학교 화면과 그 로딩·오류·없음 화면이 함께 쓰는 틀(판 꼴 폭 틀·머리 자리·본문)과 제목만 아는 화면의 머리를 소유한다. 같은
 * 틀이라 불러오는 동안과 다 불러온 뒤의 칸이 같은 자리에 선다.
 */
import type { ReactNode } from 'react';

import { PageFrame } from '@/shared/ui/page-frame';

export function SchoolFrame({
  heading,
  children
}: {
  /** 학교 이름 제목(`h1 id='school-title'`)을 담은 머리다. */
  readonly heading: ReactNode;
  readonly children: ReactNode;
}) {
  return (
    <PageFrame width='panels' labelledBy='school-title' slot='school-screen' className='gap-4'>
      {heading}
      {children}
    </PageFrame>
  );
}

export function SchoolTitle({ children }: { readonly children: ReactNode }) {
  return (
    <h1
      id='school-title'
      className='text-title font-extrabold tracking-tight text-balance text-ink-1'
    >
      {children}
    </h1>
  );
}
