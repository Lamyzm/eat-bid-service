/** @module 책임: 심화 분석 화면·로딩·오류 화면이 함께 쓰는 배치(공통 화면 틀 위의 제목과 본문 간격)를 소유한다. */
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
    <PageFrame width='fill' labelledBy='analysis-title' slot='analysis-screen' className='gap-5'>
      <PageHeader id='analysis-title' title='심화 분석' aside={aside} />
      {children}
    </PageFrame>
  );
}
