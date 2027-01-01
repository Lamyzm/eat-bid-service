/** @module 책임: 업체 찾기 화면과 그 뼈대가 함께 쓰는 틀과 머리를 그린다. 읽는 동안과 읽은 뒤의 칸이 같은 자리에 선다(#1676). */
import type { ReactNode } from 'react';

import { PageFrame, PageHeader } from '@/shared/ui/page-frame';

export function FirmsFrame({
  titleId,
  aside,
  children
}: {
  readonly titleId: string;
  /** 제목 오른쪽의 상호 찾기 칸이나 그 뼈대다. */
  readonly aside?: ReactNode;
  readonly children: ReactNode;
}) {
  return (
    <PageFrame
      width='panels'
      labelledBy={titleId}
      slot='admin-firms'
      className='gap-3 pt-5 lg:pt-5'
    >
      <PageHeader id={titleId} title='업체' aside={aside} />
      {children}
    </PageFrame>
  );
}
