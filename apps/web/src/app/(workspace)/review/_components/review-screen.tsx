/**
 * @module 책임: 성적 화면의 상태(성적·사업장 없음·원본 업체에 이어진 사업장 없음·조회 실패)를 하나씩 그린다. 성적은 사업장마다 판 하나
 * — 위에 지난 석 달 두 줄과 하한 줄, 아래에 달별 낙찰 — 를 두고 같은 집 사업장을 합치지 않는다.
 */
import Link from 'next/link';

import { EmptyState } from '@/shared/ui/empty-state';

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
      id={id}
      aria-labelledby={`${id}-title`}
      data-slot='review-business'
      className='grid scroll-mt-24 gap-5 rounded-panel bg-card px-7 py-6'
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

function BusinessJump({ view }: { readonly view: ReviewBoard }) {
  if (view.businesses.length < 2) return null;
  return (
    <nav aria-label='사업장' className='flex flex-wrap gap-1 rounded-control bg-line p-1'>
      {view.businesses.map((board) => (
        <a
          key={board.report.businessId}
          href={`#business-${board.report.businessId}`}
          className='inline-flex h-9 items-center rounded-chip px-3 text-label font-semibold text-ink-2 hover:bg-panel hover:text-ink-1'
        >
          {board.report.name}
        </a>
      ))}
    </nav>
  );
}

export function ReviewScreen({ view }: { readonly view: ReviewView }) {
  if (view.kind === 'ready')
    return (
      <ReviewFrame
        aside={
          <div className='flex flex-wrap items-center justify-end gap-x-4 gap-y-2'>
            <span>{view.todayText}</span>
            <BusinessJump view={view} />
          </div>
        }
      >
        {view.businesses.map((board) => (
          <BusinessCard key={board.report.businessId} board={board} view={view} />
        ))}
        <ReviewHelp />
      </ReviewFrame>
    );
  if (view.kind === 'no-business')
    return (
      <ReviewFrame>
        <EmptyState
          title='등록한 사업장이 없어요.'
          action={
            <Link href='/setup' className={linkClass}>
              사업장 등록하기
            </Link>
          }
        />
      </ReviewFrame>
    );
  if (view.kind === 'unlinked')
    return (
      <ReviewFrame>
        <EmptyState title='등록한 사업장의 eaT 투찰 기록을 아직 찾지 못했어요.' />
      </ReviewFrame>
    );
  return (
    <ReviewFrame>
      <EmptyState title='성적을 불러오지 못했어요.' />
    </ReviewFrame>
  );
}
