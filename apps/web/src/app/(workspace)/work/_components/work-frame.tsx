/** @module 책임: 넣을 공고 화면과 로딩 화면이 함께 쓰는 배치(공통 화면 틀 위의 제목·기준 시각·운영자 업체 막대·둘러보기 줄·본문)를 소유한다. */
import type { ReactNode } from 'react';

import { PageFrame, PageHeader } from '@/shared/ui/page-frame';

export function WorkFrame({
  stamp,
  tools = null,
  line = null,
  children
}: {
  readonly stamp: ReactNode;
  /** 운영자 업체 막대다. 제목 줄 오른쪽에 선다. 운영자가 아니면 없다. */
  readonly tools?: ReactNode;
  /** 업체 하나를 둘러보는 중일 때만 제목 아래에 서는 한 줄이다. */
  readonly line?: ReactNode;
  readonly children: ReactNode;
}) {
  const header = <PageHeader id='work-title' title='넣을 공고' aside={stamp} />;
  return (
    <PageFrame width='wide' labelledBy='work-title' slot='work-screen' className='gap-6'>
      {/* 막대가 따로 한 줄을 차지하면 첫 화면 공고 줄이 폭마다 한 줄씩 밀린다(#241 정본, 2026-12-05 e2e 측정). 제목 줄에 함께 세운다. */}
      {tools === null ? (
        header
      ) : (
        <div className='flex flex-wrap items-center justify-between gap-x-6 gap-y-3'>
          {header}
          {tools}
        </div>
      )}
      {line}
      {children}
    </PageFrame>
  );
}
