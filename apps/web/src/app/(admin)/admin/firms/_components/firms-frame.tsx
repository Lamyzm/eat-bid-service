/**
 * @module 책임: 업체 메뉴의 두 화면(`전화할 곳`·`업체 찾기`)과 그 뼈대가 함께 쓰는 틀, 제목, 탭을 그린다. 탭을 오가도, 읽는 동안과 읽은 뒤에도 칸이 같은
 * 자리에 선다(#1676·#1689).
 */
import type { ReactNode } from 'react';

import { PageFrame, PageHeader } from '@/shared/ui/page-frame';

import { FirmsTabs } from './firms-tabs';

export function FirmsFrame({
  titleId,
  aside,
  children
}: {
  readonly titleId: string;
  /** 제목 줄 오른쪽 끝의 단추나 상호 찾기 칸, 또는 그 뼈대다. */
  readonly aside?: ReactNode;
  readonly children: ReactNode;
}) {
  return (
    <PageFrame
      width='panels'
      labelledBy={titleId}
      slot='admin-firms'
      className='@container/firms gap-3 pt-5 lg:pt-5'
    >
      <PageHeader id={titleId} title='업체' tabs={<FirmsTabs />} aside={aside} />
      {children}
    </PageFrame>
  );
}
