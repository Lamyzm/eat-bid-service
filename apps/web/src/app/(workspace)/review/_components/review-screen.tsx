/**
 * @module 책임: 성적 화면의 상태(성적·사업장 없음·원본 업체에 이어진 사업장 없음·조회 실패)를 하나씩 그린다. 성적은 머리의 사업장
 * 고르개가 정한 한 자리만 그린다 — 전체면 사업장별 요약 표, 사업장 하나면 그 판(위에 지난 석 달 두 줄과 하한 줄, 아래에 달별 낙찰).
 * 사업장이 늘어도 화면이 아래로 길어지지 않게 판을 쌓지 않는다. 운영자가 업체를 고르면 같은 판에 그 업체를 그리고, 그 업체에 보여 줄
 * 때(보여 주기·인쇄) 운영 자리를 뺀다(#403·#444). 업체 판 위에는 다시 계산한 성적 칸이 선다.
 */
import Link from 'next/link';
import type { ReactNode } from 'react';

import { ForbiddenNotice } from '@/capabilities/account';
import {
  CheckPanel,
  hiddenWhilePresenting,
  PresentationOff,
  ValueKindChips
} from '@/capabilities/operator-firm-review';
import {
  BusinessReportHead,
  BusinessReportTable
} from '@/entities/auction-ledger/components/business-report';
import { MonthTrend } from '@/entities/auction-ledger/components/month-trend';
import {
  NoBusinessNotice,
  UnobservedFirmNotice
} from '@/entities/business/components/business-notices';
import { cn } from '@/shared/lib/cn';
import { EmptyState, ReadFailure } from '@/shared/ui/empty-state';

import { CheckCustomRange } from '../_check/components/check-custom-range';
import { BusinessPicker } from '../_business/components/business-picker';
import { FirmHeadLine } from '../_firm/components/firm-head';
import { MonthlyReport } from '../_monthly/components/monthly-report';
import { ReportMonthPicker } from '../_monthly/components/report-month-picker';
import { MonthTable } from '../_trend/components/month-table';
import type { BusinessBoard, ReviewBoard, ReviewView } from '../load-review-page';
import { ReviewFrame } from './review-frame';
import './review-screen.css';

/** 판 꼴의 안쪽 판이다. `firm`은 다시 계산한 성적 칸과 업체 판을 넓은 판에서 나란히, `single`은 판 하나를 최대 폭까지 세운다. */
function Board({
  kind,
  solo = false,
  children
}: {
  readonly kind: 'firm' | 'single';
  /** 보여 주기에서 업체 판이 빠지는가(다시 계산한 성적이 선 때). 그때만 남은 칸이 판을 혼자 쓴다. */
  readonly solo?: boolean;
  readonly children: ReactNode;
}) {
  return (
    <div className='review-body'>
      <div className='review-board' data-board={kind} data-solo={solo}>
        {children}
      </div>
    </div>
  );
}

const linkClass = 'text-body font-bold text-brand-strong hover:underline';

function BusinessCard({
  board,
  view
}: {
  readonly board: BusinessBoard;
  readonly view: ReviewBoard;
}) {
  const id = `business-${board.report.businessId}`;
  const kinds = board.valueKinds;
  return (
    <section
      aria-labelledby={`${id}-title`}
      data-slot='review-business'
      className='grid gap-5 rounded-panel bg-card px-7 py-6'
    >
      <BusinessReportHead report={board.report} rangeText={view.rangeText} />
      <BusinessReportTable
        report={board.report}
        rangeText={view.rangeText}
        oursNote={kinds === undefined ? null : <ValueKindChips tally={kinds.report} />}
      />
      <div className='mt-4 grid gap-4'>
        <MonthTrend trend={board.trend} options={view.trendOptions} titleId={`${id}-trend`} />
        <MonthTable
          trend={board.trend}
          name={board.report.name}
          linkMonths={kinds === undefined}
          monthNote={
            kinds === undefined
              ? undefined
              : (month) => <ValueKindChips tally={kinds.byMonth[month]} />
          }
        />
      </div>
    </section>
  );
}

/**
 * 내 사업장 판의 달별 그림이다. 위 석 달 칸과 달별 표는 월별 보고가 대신한다 — 같은 화면에 같은 달을 다른 정의로 센 숫자 둘을 두지
 * 않는다(PDR-0018 결정 2). 그림은 보고와 같은 공고만 센 줄로 그린다.
 */
function OwnTrendCard({
  board,
  view
}: {
  readonly board: BusinessBoard;
  readonly view: ReviewBoard;
}) {
  const id = `business-${board.report.businessId}`;
  return (
    <section
      aria-labelledby={`${id}-trend`}
      data-slot='review-business'
      className='grid gap-4 rounded-panel bg-panel px-panel py-5 shadow-panel'
    >
      <MonthTrend trend={board.trend} options={view.trendOptions} titleId={`${id}-trend`} />
    </section>
  );
}

function ReviewFocusView({ view }: { readonly view: ReviewBoard }) {
  switch (view.focus.kind) {
    case 'firm':
      // 다시 계산한 성적이 있으면 업체에 보여 줄 때 그 판 하나만 남긴다. 장부 판의 표지는 다른 규칙이라 둘이 엇갈릴 수 있다(#465).
      return (
        <Board kind='firm' solo={view.focus.check.kind === 'scored'}>
          {/* 업체가 바뀌면 칸을 새로 그린다. 같은 칸이 남으면 갈래가 바뀐 것으로 읽혀 초점이 튄다. */}
          <CheckPanel
            key={view.focus.head.firmId}
            check={view.focus.check}
            range={view.focus.checkRange}
            customRange={<CheckCustomRange range={view.focus.checkRange} />}
          />
          <div className={view.focus.check.kind === 'scored' ? hiddenWhilePresenting : undefined}>
            <BusinessCard board={view.focus.board} view={view} />
          </div>
        </Board>
      );
    case 'firm-missing':
      return <EmptyState title='이 업체 투찰 기록을 찾지 못했어요.' />;
    case 'all':
      return (
        <Board kind='single'>
          {view.report === undefined ? null : <MonthlyReport view={view.report.view} />}
        </Board>
      );
    case 'business':
      return (
        <Board kind='single'>
          {view.report === undefined ? null : <MonthlyReport view={view.report.view} />}
          <OwnTrendCard board={view.focus.board} view={view} />
        </Board>
      );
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

export function ReviewScreen({
  view,
  tools = null
}: {
  readonly view: ReviewView;
  /** 운영자 업체 막대다. 운영자가 아니면 없다. */
  readonly tools?: ReactNode;
}) {
  if (view.kind === 'ready' && view.focus.kind === 'firm')
    // 업체 판의 운영 자리(업체 막대·내 사업장 고르개)는 그 업체에 보여 줄 때 빠진다. 고르개는 우리 사업장 이름을 담는다.
    return (
      <ReviewFrame
        tools={tools === null ? null : <div className={hiddenWhilePresenting}>{tools}</div>}
        line={<FirmHeadLine head={view.focus.head} />}
        aside={
          <div
            className={cn(
              'flex flex-wrap items-center justify-end gap-x-4 gap-y-2',
              hiddenWhilePresenting
            )}
          >
            <span>{view.todayText}</span>
            <BusinessPicker choices={view.choices} />
          </div>
        }
      >
        <ReviewFocusView view={view} />
      </ReviewFrame>
    );
  if (view.kind === 'ready')
    return (
      <ReviewFrame
        tools={tools}
        title={view.report?.view.title}
        aside={
          <div className='flex flex-wrap items-center justify-end gap-x-4 gap-y-2'>
            {view.report === undefined ? (
              <span>{view.todayText}</span>
            ) : (
              <>
                <span>
                  {view.report.view.periodText} · {view.report.asOfText}
                </span>
                <ReportMonthPicker choices={view.report.monthChoices} />
              </>
            )}
            <BusinessPicker choices={view.choices} />
          </div>
        }
      >
        <PresentationOff />
        <ReviewFocusView view={view} />
      </ReviewFrame>
    );
  if (view.kind === 'no-business')
    return (
      <ReviewFrame tools={tools}>
        <PresentationOff />
        <NoBusinessNotice />
      </ReviewFrame>
    );
  if (view.kind === 'forbidden')
    return (
      <ReviewFrame tools={tools}>
        <PresentationOff />
        <ForbiddenNotice />
      </ReviewFrame>
    );
  if (view.kind === 'unlinked')
    return (
      <ReviewFrame tools={tools}>
        <PresentationOff />
        <UnobservedFirmNotice />
      </ReviewFrame>
    );
  return (
    <ReviewFrame tools={tools}>
      <PresentationOff />
      <ReadFailure subject='성적' />
    </ReviewFrame>
  );
}
