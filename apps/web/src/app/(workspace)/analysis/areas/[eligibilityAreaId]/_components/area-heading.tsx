/**
 * @module 책임: 지역 상세 머리 — 빵부스러기(전국 › 시도 › 지역)·지역 제목·기간 한 줄 — 를 그린다. `전국`은 홈의 전국 현황판을 펼친다.
 */
import Link from 'next/link';
import { Fragment } from 'react';

import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator
} from '@/shared/ui/breadcrumb';

import type { AreaHeadingView } from '../_utils/present-area';

export function AreaHeading({ heading }: { readonly heading: AreaHeadingView }) {
  return (
    <div className='grid min-w-0 gap-1 px-1'>
      <Breadcrumb>
        <BreadcrumbList className='gap-1 text-table text-ink-3'>
          {heading.crumbs.map((crumb, index) => (
            // 구분 표지는 목록 칸(li)이라 조각 칸 안이 아니라 곁에 둔다 — li 안의 li는 HTML이 허락하지 않는다.
            <Fragment key={crumb.label}>
              {index > 0 ? <BreadcrumbSeparator className='text-ink-3' /> : null}
              <BreadcrumbItem>
                {crumb.href !== null ? (
                  <Link href={crumb.href} className='font-semibold text-ink-3 hover:text-ink-1'>
                    {crumb.label}
                  </Link>
                ) : index === heading.crumbs.length - 1 ? (
                  <BreadcrumbPage className='font-semibold text-ink-2'>
                    {crumb.label}
                  </BreadcrumbPage>
                ) : (
                  <span className='font-semibold'>{crumb.label}</span>
                )}
              </BreadcrumbItem>
            </Fragment>
          ))}
        </BreadcrumbList>
      </Breadcrumb>
      {/* 화면 제목(h1 `심화 분석`)은 틀이 숨은 글로 둔다. 지역 이름은 그 아래 첫 제목이다. */}
      <h2 id='area-title' tabIndex={-1} className='text-heading font-bold text-ink-1 outline-none'>
        {heading.title}
      </h2>
      <p className='text-table text-ink-3'>{heading.subtitle}</p>
    </div>
  );
}
