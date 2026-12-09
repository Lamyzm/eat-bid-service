/**
 * @module 책임: 성적 화면의 상태(성적·사업장 없음·원본 업체에 이어진 사업장 없음·조회 실패)를 하나씩 그린다. 성적은 머리의 사업장
 * 고르개가 정한 한 자리만 그린다 — 전체면 사업장별 요약 표, 사업장 하나면 그 판(위에 지난 석 달 두 줄과 하한 줄, 아래에 달별 낙찰).
 * 사업장이 늘어도 화면이 아래로 길어지지 않게 판을 쌓지 않는다.
 */
import Link from 'next/link';

import { ForbiddenNotice } from '@/capabilities/account';
import {
  NoBusinessNotice,
  UnobservedFirmNotice
} from '@/entities/business/components/business-notices';
import { EmptyState, ReadFailure } from '@/shared/ui/empty-state';

import { BusinessPicker } from '../_business/components/business-picker';
import { BusinessSummary } from '../_business/components/business-summary';
import { BusinessReportHead, BusinessReportTable } from '../_report/components/business-report';
import { MonthTable } from '../_trend/components/month-table';
import { MonthTrend } from '../_trend/components/month-trend';
import type { BusinessBoard, ReviewBoard, ReviewView } from '../load-review-page';
import { ReviewFrame } from './review-frame';
import { ReviewHelp } from './review-help';

const linkClass = 'text-body font-bold text-brand-strong hover:underline';

function BusinessCard({
  board,
  view
}: {
  readonly board: BusinessBoard;
  readonly view: ReviewBoard;
}) {
  const id = `business-${board.report.businessId}`;
  return (
    <section
      aria-labelledby={`${id}-title`}
      data-slot='review-business'
      className='grid gap-5 rounded-panel bg-card px-7 py-6'
    >
      <BusinessReportHead report={board.report} rangeText={view.rangeText} />
      <BusinessReportTable report={board.report} rangeText={view.rangeText} />
      <div className='mt-4 grid gap-4'>
        <MonthTrend trend={board.trend} options={view.trendOptions} titleId={`${id}-trend`} />
        <MonthTable trend={board.trend} name={board.report.name} />
      </div>
    </section>
  );
}

function ReviewFocusView({ view }: { readonly view: ReviewBoard }) {
  switch (view.focus.kind) {
    case 'all':
      return <BusinessSummary rows={view.focus.rows} rangeText={view.rangeText} />;
    case 'business':
      return <BusinessCard board={view.focus.board} view={view} />;
    case 'missing':
      return (
        <EmptyState
          title='고른 사업장을 찾지 못했어요.'
          action={
            <Link href={view.focus.allHref} className={linkClass}>
              전체 보기
            </Link>
          }
        />
      );
  }
}

export function ReviewScreen({ view }: { readonly view: ReviewView }) {
  if (view.kind === 'ready')
    return (
      <ReviewFrame
        aside={
          <div className='flex flex-wrap items-center justify-end gap-x-4 gap-y-2'>
            <span>{view.todayText}</span>
            <BusinessPicker choices={view.choices} />
          </div>
        }
      >
        <ReviewFocusView view={view} />
        <ReviewHelp />
      </ReviewFrame>
    );
  if (view.kind === 'no-business')
    return (
      <ReviewFrame>
        <NoBusinessNotice />
      </ReviewFrame>
    );
  if (view.kind === 'forbidden')
    return (
      <ReviewFrame>
        <ForbiddenNotice />
      </ReviewFrame>
    );
  if (view.kind === 'unlinked')
    return (
      <ReviewFrame>
        <UnobservedFirmNotice />
      </ReviewFrame>
    );
  return (
    <ReviewFrame>
      <ReadFailure subject='성적' />
    </ReviewFrame>
  );
}
