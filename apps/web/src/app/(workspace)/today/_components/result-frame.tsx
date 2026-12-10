/** @module 책임: 결과 화면과 로딩 화면이 함께 쓰는 배치(공통 화면 틀 위의 제목과 본문 간격)를 소유한다. */
import type { ReactNode } from 'react';

import { PageFrame, PageHeader } from '@/shared/ui/page-frame';

export function ResultFrame({
  aside = null,
  children
}: {
  readonly aside?: ReactNode;
  readonly children: ReactNode;
}) {
  return (
    <PageFrame width='wide' labelledBy='result-title' slot='result-screen' className='gap-5'>
      <PageHeader id='result-title' title='결과' aside={aside} />
      {children}
    </PageFrame>
  );
}
