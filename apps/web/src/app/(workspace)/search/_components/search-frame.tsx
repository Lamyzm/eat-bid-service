/** @module 책임: 검색 화면과 로딩 화면이 함께 쓰는 배치(공통 화면 틀 위의 제목과 본문 간격)를 소유한다. */
import type { ReactNode } from 'react';

import { PageFrame, PageHeader } from '@/shared/ui/page-frame';

export function SearchFrame({
  title,
  children
}: {
  readonly title: ReactNode;
  readonly children: ReactNode;
}) {
  return (
    <PageFrame width='wide' labelledBy='search-title' slot='search-screen' className='gap-4'>
      <PageHeader id='search-title' title={title} />
      {children}
    </PageFrame>
  );
}
