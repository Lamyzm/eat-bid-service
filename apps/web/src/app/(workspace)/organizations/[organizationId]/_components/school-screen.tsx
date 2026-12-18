/**
 * @module 책임: 학교 화면의 상태(학교 판·사업장 없음·원본 업체에 이어진 사업장 없음·권한 없음·조회 실패)를 하나씩 그린다. 학교 판은 큰 열(열린
 * 공고·지난 공고 그림·산점도), 지난 공고 표, 오른쪽 열(낙찰 업체·자주 넣는 업체·내 성적·참가제한지역)을 판 틀에 놓는다. 없는 학교는 route가
 * `notFound()`로 보낸다.
 */
import type { CSSProperties, ReactNode } from 'react';

import { ForbiddenNotice } from '@/capabilities/account';
import {
  NoBusinessNotice,
  UnobservedFirmNotice
} from '@/entities/business/components/business-notices';
import { EmptyState, ReadFailure } from '@/shared/ui/empty-state';

import { EligibilityAreas } from '../_areas/components/eligibility-areas';
import { FrequentBidders } from '../_bidders/components/frequent-bidders';
import { WinnersPanel } from '../_bidders/components/winners-panel';
import { OpenNotices } from '../_open/components/open-notices';
import { PastPanel } from '../_past/components/past-panel';
import { MyRecordPanel } from '../_record/components/my-record-panel';
import { ScatterPanel } from '../_scatter/components/scatter-panel';
import { PastTable } from '../_table/components/past-table';
import type { SchoolBoard } from '../_utils/school-view';
import type { SchoolView } from '../load-organization';
import { SchoolFrame, SchoolTitle } from './school-frame';
import { SchoolHeading } from './school-heading';
import './school-screen.css';

/**
 * 넓은 틀에서 큰 열(그림)이 멈추는 폭이다. 점 하나에 120px까지만 늘려 점이 적은 학교의 그림이 빈 판으로 늘어나지 않게 하고(screen-system §4
 * 공고 상세와 같은 규칙), 열린 공고 줄이 읽히도록 800px 아래로는 줄이지 않는다.
 */
function mainMax(board: SchoolBoard): string {
  const points = board.past.rows.filter((row) => row.gapPp !== null).length;
  return `${Math.min(2000, Math.max(800, points * 120))}px`;
}

function Board({ board }: { readonly board: SchoolBoard }) {
  const name = board.heading.name;
  const empty = board.past.rows.length === 0;
  return (
    <div className='school-frame'>
      <div
        className='school-board'
        data-slot='school-board'
        data-empty={empty ? '' : undefined}
        style={{ '--school-main-max': mainMax(board) } as CSSProperties}
      >
        <div className='school-main'>
          <OpenNotices view={board.open} businesses={board.businesses} />
          {empty ? (
            // 지난 1년 공고가 없는 학교(처음 공고를 낸 학교 등)는 빈 그림·표 셋 대신 이 한 덩이다(06 §6.2).
            <section
              aria-label='지난 공고'
              data-slot='school-past-empty'
              className='rounded-panel bg-panel px-panel py-5 shadow-panel'
            >
              <EmptyState title='지난 1년 개찰한 공고가 없어요' />
            </section>
          ) : (
            <>
              <PastPanel view={board.past} businesses={board.businesses} schoolName={name} />
              <ScatterPanel view={board.past} open={board.open} schoolName={name} />
            </>
          )}
        </div>
        {empty ? null : (
          <div className='school-table'>
            <PastTable view={board.past} businesses={board.businesses} />
          </div>
        )}
        <aside className='school-rail' aria-label='이 학교 정보'>
          <WinnersPanel view={board.bidders} />
          <FrequentBidders view={board.bidders} />
          {/* 지난 공고가 없으면 셀 공고도, 견줄 조건도 없다 — 빈 숫자만 남는 판을 세우지 않는다. */}
          {empty ? null : <MyRecordPanel view={board.past} businesses={board.businesses} />}
          <EligibilityAreas view={board.areas} />
        </aside>
      </div>
    </div>
  );
}

function Plain({ children }: { readonly children: ReactNode }) {
  return <SchoolFrame heading={<SchoolTitle>학교</SchoolTitle>}>{children}</SchoolFrame>;
}

export function SchoolScreen({
  view
}: {
  readonly view: Exclude<SchoolView, { kind: 'not-found' }>;
}) {
  switch (view.kind) {
    case 'ready':
      return (
        <SchoolFrame heading={<SchoolHeading view={view.heading} past={view.past} />}>
          <Board board={view} />
        </SchoolFrame>
      );
    case 'no-business':
      return (
        <Plain>
          <NoBusinessNotice />
        </Plain>
      );
    case 'forbidden':
      return (
        <Plain>
          <ForbiddenNotice />
        </Plain>
      );
    case 'unlinked':
      return (
        <Plain>
          <UnobservedFirmNotice />
        </Plain>
      );
    case 'failed':
      return (
        <Plain>
          <ReadFailure subject='학교' />
        </Plain>
      );
  }
}
