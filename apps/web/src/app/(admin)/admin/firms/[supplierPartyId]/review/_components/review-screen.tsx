/**
 * @module 책임: 운영자가 업체 하나의 성적을 둘러보는 화면의 상태(성적·권한 없음)를 하나씩 그린다. 판 위에는 업체 머리 줄, 왼쪽에는 다시
 * 계산한 성적 칸, 오른쪽에는 장부 성적 판(지난 석 달 두 줄과 하한 줄, 달별 낙찰)이 선다. 그 업체에 보여 줄 때(보여 주기·인쇄)는 운영
 * 자리를 뺀다(#403·#444). 옛 성적 화면의 업체 모드를 운영 업체 화면 아래로 옮긴 것이다(#1176).
 */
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

import { CheckCustomRange } from '../_check/components/check-custom-range';
import { FirmHeadLine } from '../_firm/components/firm-head';
import { MonthTable } from '../_trend/components/month-table';
import type { FirmReviewBoard, FirmReviewView } from '../load-firm-review';
import { ReviewFrame } from './review-frame';
import './review-screen.css';

/** 판 꼴의 안쪽 판이다. 다시 계산한 성적 칸과 업체 판을 넓은 판에서 나란히 세운다. */
function Board({
  solo,
  children
}: {
  /** 보여 주기에서 업체 판이 빠지는가(다시 계산한 성적이 선 때). 그때만 남은 칸이 판을 혼자 쓴다. */
  readonly solo: boolean;
  readonly children: ReactNode;
}) {
  return (
    <div className='review-body'>
      <div className='review-board' data-board='firm' data-solo={solo}>
        {children}
      </div>
    </div>
  );
}

function FirmCard({ view }: { readonly view: FirmReviewBoard }) {
  const { board } = view;
  const id = `business-${board.report.businessId}`;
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
        oursNote={<ValueKindChips tally={board.valueKinds.report} />}
      />
      <div className='mt-4 grid gap-4'>
        <MonthTrend trend={board.trend} options={view.trendOptions} titleId={`${id}-trend`} />
        <MonthTable
          trend={board.trend}
          name={board.report.name}
          renderMonthNote={(month) => <ValueKindChips tally={board.valueKinds.byMonth[month]} />}
        />
      </div>
    </section>
  );
}

export function ReviewScreen({
  view,
  tools
}: {
  readonly view: FirmReviewView;
  /** 업체 둘러보기 막대다. 그 업체에 보여 줄 때는 빠진다. */
  readonly tools: ReactNode;
}) {
  if (view.kind !== 'firm')
    // 'not-found'는 page가 404로 보내므로 이 화면에 오지 않는다. 남은 갈래는 권한 없음이다.
    return (
      <ReviewFrame>
        <PresentationOff />
        <ForbiddenNotice />
      </ReviewFrame>
    );
  return (
    <ReviewFrame
      tools={<div className={hiddenWhilePresenting}>{tools}</div>}
      line={<FirmHeadLine head={view.head} />}
      aside={<span className={hiddenWhilePresenting}>{view.todayText}</span>}
    >
      {/* 다시 계산한 성적이 있으면 업체에 보여 줄 때 그 판 하나만 남긴다. 장부 판의 표지는 다른 규칙이라 둘이 엇갈릴 수 있다(#465). */}
      <Board solo={view.check.kind === 'scored'}>
        {/* 업체가 바뀌면 칸을 새로 그린다. 같은 칸이 남으면 갈래가 바뀐 것으로 읽혀 초점이 튄다. */}
        <CheckPanel
          key={view.head.firmId}
          check={view.check}
          range={view.checkRange}
          customRange={<CheckCustomRange range={view.checkRange} />}
        />
        <div className={view.check.kind === 'scored' ? hiddenWhilePresenting : undefined}>
          <FirmCard view={view} />
        </div>
      </Board>
    </ReviewFrame>
  );
}
