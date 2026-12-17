/**
 * @module 책임: 지역 상세 머리 — 빵부스러기(심화 분석 › 전국 › 시도 › 지역)·지역 제목·기간 한 줄과, 같은 지역을 내 지역 탭에서 보는 링크 — 를
 * 그린다. 탭 줄은 두지 않는다(지역 상세는 탭 밖 화면, 05 §5.1).
 */
import Link from 'next/link';
import { Fragment } from 'react';

import { buildAnalysisRoute } from '@/routing/analysis';
import type { AnalysisPeriod } from '@/shared/lib/analysis-search';
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator
} from '@/shared/ui/breadcrumb';

import type { AreaHeadingView } from '../_utils/present-area';

export function AreaHeading({
  id,
  heading,
  period
}: {
  readonly id: string;
  readonly heading: AreaHeadingView;
  readonly period: AnalysisPeriod;
}) {
  return (
    <div className='flex flex-wrap items-end justify-between gap-x-6 gap-y-2 px-1'>
      <div className='grid min-w-0 gap-1'>
        <Breadcrumb>
          <BreadcrumbList className='gap-1 text-table text-ink-3'>
            {heading.crumbs.map((crumb, index) => (
              // 구분 표지는 목록 칸(li)이라 조각 칸 안이 아니라 곁에 둔다 — li 안의 li는 HTML이 허락하지 않는다.
              <Fragment key={crumb.label}>
                {index > 0 ? <BreadcrumbSeparator className='text-ink-3' /> : null}
                <BreadcrumbItem>
                  {crumb.href === null ? (
                    <BreadcrumbPage className='font-semibold text-ink-2'>
                      {crumb.label}
                    </BreadcrumbPage>
                  ) : (
                    <Link href={crumb.href} className='font-semibold text-ink-3 hover:text-ink-1'>
                      {crumb.label}
                    </Link>
                  )}
                </BreadcrumbItem>
              </Fragment>
            ))}
          </BreadcrumbList>
        </Breadcrumb>
        {/* 화면 제목(h1 `심화 분석`)은 틀이 숨은 글로 둔다. 지역 이름은 그 아래 첫 제목이다. */}
        <h2
          id='area-title'
          tabIndex={-1}
          className='text-heading font-bold text-ink-1 outline-none'
        >
          {heading.title}
        </h2>
        <p className='text-table text-ink-3'>{heading.subtitle}</p>
      </div>
      <Link
        href={buildAnalysisRoute({ areaId: id, period, businessId: null })}
        className='text-table font-semibold text-brand-strong hover:underline'
      >
        내 지역에서 보기 ›
      </Link>
    </div>
  );
}
