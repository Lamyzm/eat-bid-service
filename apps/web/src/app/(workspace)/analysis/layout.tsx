/**
 * @module 책임: 지역 상세와 그 뼈대·오류가 함께 서는 판 꼴 틀, 화면 제목, 검색 상태 adapter를 소유한다.
 */
import { NuqsAdapter } from 'nuqs/adapters/next/app';
import type { ReactNode } from 'react';

import { PageFrame } from '@/shared/ui/page-frame';

const TITLE_ID = 'analysis-title';

export default function AnalysisLayout({ children }: { readonly children: ReactNode }) {
  return (
    <PageFrame width='panels' labelledBy={TITLE_ID} slot='analysis' className='gap-4'>
      {/* 지역 이름(h2) 위의 화면 제목이다. sr-only는 절대 위치라 틀의 줄 간격을 먹지 않는다. */}
      <h1 id={TITLE_ID} className='sr-only'>
        심화 분석
      </h1>
      {/* 기간·조건이 주소에 산다. 화면과 뼈대·오류가 같은 adapter 아래에 선다. */}
      <NuqsAdapter>{children}</NuqsAdapter>
    </PageFrame>
  );
}
