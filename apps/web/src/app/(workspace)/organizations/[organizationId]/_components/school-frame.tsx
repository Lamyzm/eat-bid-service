/** @module 책임: 학교 화면과 로딩 화면이 함께 쓰는 배치(공통 화면 틀 위의 학교 이름과 본문 간격)를 소유한다. */
import type { ReactNode } from 'react';

import { PageFrame, PageHeader } from '@/shared/ui/page-frame';

export function SchoolFrame({
  title,
  aside = null,
  children
}: {
  readonly title: ReactNode;
  readonly aside?: ReactNode;
  readonly children: ReactNode;
}) {
  return (
    <PageFrame width='wide' labelledBy='school-title' slot='school-screen' className='gap-4'>
      <PageHeader id='school-title' title={title} aside={aside} />
      {children}
    </PageFrame>
  );
}
