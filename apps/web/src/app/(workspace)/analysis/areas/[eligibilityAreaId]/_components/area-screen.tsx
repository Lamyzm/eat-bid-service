/**
 * @module 책임: 지역 상세를 화면 상태(준비·공고 없음)마다 조립한다 — 머리, 그림 칸(요약·낙찰 점 그림·달마다), 표 칸(학교·낙찰 업체),
 * 오른쪽 칸(내 성적·열린 공고·같은 시도 다른 지역), 기준 한 줄. 칸의 자리는 판 꼴 CSS(`area-screen.css`)가 틀 폭으로 정한다.
 */
import Link from 'next/link';

import type { AnalysisPeriod } from '@/shared/lib/analysis-search';
import { EmptyState } from '@/shared/ui/empty-state';

import { DistributionPanel } from '../_distribution/components/distribution-panel';
import { MonthPanel } from '../_months/components/month-panel';
import { AreaOpenNotices } from '../_open/components/area-open-notices';
import { AreaRecordPanel } from '../_record/components/area-record-panel';
import { AreaSchoolsTable } from '../_schools/components/area-schools-table';
import { SiblingAreas } from '../_siblings/components/sibling-areas';
import { AreaSummary } from '../_summary/components/area-summary';
import { AreaWinnersTable } from '../_winners/components/area-winners-table';
import type { AreaView } from '../load-area';
import { AreaHeading } from './area-heading';
import './area-screen.css';

export function AreaScreen({
  view,
  period
}: {
  readonly view: Exclude<AreaView, { kind: 'not-found' }>;
  readonly period: AnalysisPeriod;
}) {
  if (view.kind === 'empty')
    return (
      <div className='area-frame grid gap-4'>
        <AreaHeading id={view.id} heading={view.heading} period={period} />
        <div className='area-board'>
          <div className='area-chart'>
            <EmptyState
              title='이 기간에 연 공고가 없어요'
              description='기간을 늘리거나 같은 시도의 다른 지역을 보세요.'
              action={
                <Link
                  href='/analysis/national'
                  className='text-table font-semibold text-brand-strong hover:underline'
                >
                  전국에서 다른 지역 보기 ›
                </Link>
              }
            />
          </div>
          <div className='area-rail'>
            <SiblingAreas siblings={view.siblings} period={period} />
          </div>
        </div>
      </div>
    );
  return (
    <div className='area-frame grid gap-4'>
      <AreaHeading id={view.id} heading={view.heading} period={period} />
      <div className='area-board'>
        <div className='area-chart grid min-w-0 gap-4'>
          <AreaSummary stats={view.stats} />
          <DistributionPanel
            title={view.heading.title.replace(/ 공고$/, '')}
            period={period}
            answer={view.answer}
            answerSample={view.answerSample}
            conditions={view.conditions}
            awards={view.awards}
            record={view.record}
            businessIds={view.businesses.map((business) => business.businessId)}
          />
          <MonthPanel months={view.months} />
        </div>
        <div className='area-rail grid min-w-0 gap-4'>
          <AreaRecordPanel businesses={view.businesses} record={view.record} />
          <AreaOpenNotices open={view.open} areaId={view.id} />
          <SiblingAreas siblings={view.siblings} period={period} />
        </div>
        <div className='area-tables grid min-w-0 gap-4'>
          <AreaSchoolsTable schools={view.schools} />
          <AreaWinnersTable winners={view.winners} />
        </div>
      </div>
      {view.basis === null ? null : <p className='px-1 text-table text-ink-3'>{view.basis}</p>}
    </div>
  );
}
