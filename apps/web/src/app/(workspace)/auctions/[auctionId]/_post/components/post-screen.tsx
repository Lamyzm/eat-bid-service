/**
 * @module 책임: 개찰 뒤 판(명단 대기·명단·유찰)을 갈래대로 고르고 이 학교 지난 낙찰과 오른쪽 `내 결과` 칸을 한 판 틀에 놓는다. 그림 표지와 내 결과
 * 줄의 짝 강조 상태를 둘에 함께 넘긴다.
 */
'use client';

import type { ReactNode } from 'react';

import type { PrivateWorkspaceScope } from '@/api/account';

import type { PastAwardsView } from '@/app/(workspace)/auctions/[auctionId]/_past/utils/past-view';
import { usePairedHighlight } from '../hooks/use-paired-highlight';
import type { PostBodyView } from '../utils/post-view';
import { FailedState } from './failed-state';
import { FloorSpreadPanel } from './floor-spread-panel';
import { MyResultsRail } from './my-results-rail';
import { PastAwardsMini } from './past-awards-mini';
import { RosterTable } from './roster-table';
import { RosterWaiting } from './roster-waiting';
import { ValuePlacePanel } from './value-place-panel';
import './post-screen.css';

function Main({
  body,
  scope,
  auctionId,
  highlight
}: {
  readonly body: PostBodyView;
  readonly scope: PrivateWorkspaceScope | null;
  readonly auctionId: string;
  readonly highlight: ReturnType<typeof usePairedHighlight>;
}) {
  switch (body.kind) {
    case 'roster-waiting':
      return <RosterWaiting scope={scope} auctionId={auctionId} expectedText={body.expectedText} />;
    case 'roster':
      return (
        <>
          {body.place === null ? null : (
            <ValuePlacePanel view={body.place} highlight={highlight} outcomeText='결과 모름' />
          )}
          {body.spread === null ? null : <FloorSpreadPanel view={body.spread} />}
          {body.roster === null ? null : <RosterTable view={body.roster} />}
        </>
      );
    case 'failed':
      return (
        <>
          <FailedState title={body.title} detail={body.detail} />
          {body.roster === null ? null : <RosterTable view={body.roster} />}
        </>
      );
  }
}

export function PostScreen({
  body,
  past,
  sameDay,
  scope,
  auctionId
}: {
  readonly body: PostBodyView;
  readonly past: PastAwardsView;
  readonly sameDay: ReactNode;
  readonly scope: PrivateWorkspaceScope | null;
  readonly auctionId: string;
}) {
  const highlight = usePairedHighlight();
  return (
    <div className='post-frame'>
      <div className='post-board' data-slot='post-board'>
        <aside className='post-rail grid min-w-0 grid-cols-1 gap-4' aria-label='내 결과'>
          <MyResultsRail view={body.mine} highlight={highlight} />
          {sameDay}
        </aside>
        <div className='post-main grid gap-4'>
          <Main body={body} scope={scope} auctionId={auctionId} highlight={highlight} />
          <PastAwardsMini view={past} />
        </div>
      </div>
    </div>
  );
}
