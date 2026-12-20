/**
 * @module 책임: 성적 화면·로딩·오류 화면이 함께 쓰는 배치(공통 화면 틀 위의 제목·운영자 업체 막대·둘러보기 줄과 본문 간격)를 소유한다.
 * 틀은 판 꼴이다(#1073) — 넓은 창에서 안쪽 판이 폭을 나눠 쓰고(`review-screen.css`), 틀만 가운데에 두지 않는다.
 */
import type { ReactNode } from 'react';

import { PageFrame, PageHeader } from '@/shared/ui/page-frame';

export function ReviewFrame({
  title = '성적',
  aside = null,
  tools = null,
  line = null,
  children
}: {
  /** 제목이다. 월별 보고가 서면 그 달 리포트 이름("11월 리포트")이 제목이다(#1147). */
  readonly title?: string;
  readonly aside?: ReactNode;
  /** 운영자 업체 막대다. 제목 줄 오른쪽에 선다. 운영자가 아니면 없다(#403). */
  readonly tools?: ReactNode;
  /** 업체 하나를 둘러보는 중일 때만 제목 아래에 서는 줄이다. */
  readonly line?: ReactNode;
  readonly children: ReactNode;
}) {
  const header = <PageHeader id='review-title' title={title} aside={aside} />;
  return (
    <PageFrame width='panels' labelledBy='review-title' slot='review-screen' className='gap-5'>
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
