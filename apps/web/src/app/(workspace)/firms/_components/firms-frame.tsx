/**
 * @module 책임: 업체 찾기·업체 상세와 그 로딩·오류·없음 화면이 함께 쓰는 틀(폭 꼴·제목 자리)과 제목만 아는 머리를 소유한다. 같은 틀이라
 * 불러오는 동안과 다 불러온 뒤의 칸이 같은 자리에 선다.
 */
import type { ReactNode } from 'react';

import { PageFrame } from '@/shared/ui/page-frame';

/** 업체 찾기는 위에서 아래로 읽는 표라 `flow`, 업체 상세는 요약·그림·표 판이 폭을 나눠 쓰는 `panels`다(06 머리: 찾기 wide·상세 fill). */
export function FirmsFrame({
  width,
  slot,
  heading,
  children
}: {
  readonly width: 'flow' | 'panels';
  readonly slot: string;
  /** 제목(`h1 id='firms-title'`)을 담은 머리다. */
  readonly heading: ReactNode;
  readonly children: ReactNode;
}) {
  return (
    <PageFrame width={width} labelledBy='firms-title' slot={slot} className='gap-4'>
      {heading}
      {children}
    </PageFrame>
  );
}

export function FirmsTitle({ children }: { readonly children: ReactNode }) {
  return (
    <h1
      id='firms-title'
      className='text-title font-extrabold tracking-tight text-balance text-ink-1'
    >
      {children}
    </h1>
  );
}
