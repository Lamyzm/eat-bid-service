/** @module 책임: 성적 화면·로딩·오류 화면이 함께 쓰는 배치(공통 화면 틀 위의 제목과 본문 간격)를 소유한다. */
import type { ReactNode } from 'react';

import { PageFrame, PageHeader } from '@/shared/ui/page-frame';

export function ReviewFrame({
  aside = null,
  children
}: {
  readonly aside?: ReactNode;
  readonly children: ReactNode;
}) {
  return (
    <PageFrame labelledBy='review-title' slot='review-screen' className='gap-5'>
      <PageHeader id='review-title' title='성적' aside={aside} />
      {children}
    </PageFrame>
  );
}
