/**
 * @module 책임: 심화 분석 화면·로딩·오류 화면이 함께 쓰는 배치(공통 화면 틀 위의 제목과 본문 간격)를 소유한다.
 *
 * 꼴은 잠시 흐름(flow)이다. 심화 분석의 확정 꼴은 판(지역 목록 레일 + 상세 두 덩이, screen-system §4)이지만 지금 화면은 판을
 * 나눠 세우지 않아 판 꼴이면 그림 한 장이 창 폭으로 늘고 글자까지 커졌다(#971). 판 꼴 화면을 지을 때 panels로 옮긴다.
 */
import type { ReactNode } from 'react';

import { PageFrame, PageHeader } from '@/shared/ui/page-frame';

export function AnalysisFrame({
  aside = null,
  children
}: {
  readonly aside?: ReactNode;
  readonly children: ReactNode;
}) {
  return (
    <PageFrame width='flow' labelledBy='analysis-title' slot='analysis-screen' className='gap-5'>
      <PageHeader id='analysis-title' title='심화 분석' aside={aside} />
      {children}
    </PageFrame>
  );
}
