/**
 * @module 책임: 개찰 뒤 판(명단 대기·명단·유찰)을 갈래대로 고르고 이 학교 지난 낙찰과 오른쪽 `내 결과` 칸을 한 판 틀에 놓는다. 판마다 자리 이름
 * (`post-place`·`post-spread`·`post-roster`·`post-state`·`post-past`)을 달아 폭별 배치는 `post-screen.css`가 정한다. 그림 표지와 내 결과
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
import { PastAwardsMini, type PastMark } from './past-awards-mini';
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
            <div className='post-place min-w-0'>
              <ValuePlacePanel view={body.place} highlight={highlight} outcomeText='결과 모름' />
            </div>
          )}
          {body.spread === null ? null : (
            <div className='post-spread min-w-0'>
              <FloorSpreadPanel view={body.spread} />
            </div>
          )}
          {body.roster === null ? null : (
            <div className='post-roster min-w-0'>
              <RosterTable view={body.roster} />
            </div>
          )}
        </>
      );
    case 'failed':
      return (
        <>
          <div className='post-state min-w-0'>
            <FailedState title={body.title} detail={body.detail} />
          </div>
          {body.roster === null ? null : (
            <div className='post-roster min-w-0'>
              <RosterTable view={body.roster} />
            </div>
          )}
        </>
      );
  }
}

/** 배치 갈래다. 유찰은 명단이 있을 때와 없을 때 판 수가 달라 자리 표가 다르다. */
function layoutOf(body: PostBodyView): string {
  if (body.kind !== 'failed') return 'roster';
  return body.roster === null ? 'failed-bare' : 'failed';
}

export function PostScreen({
  body,
  past,
  sameDay,
  pastMark,
  scope,
  auctionId
}: {
  readonly body: PostBodyView;
  readonly past: PastAwardsView;
  readonly sameDay: ReactNode;
  /** 지난 낙찰 판에서 짚을 공고다. */
  readonly pastMark: PastMark;
  readonly scope: PrivateWorkspaceScope | null;
  readonly auctionId: string;
}) {
  const highlight = usePairedHighlight();
  return (
    <div className='post-frame'>
      <div className='post-board' data-slot='post-board' data-layout={layoutOf(body)}>
        <aside className='post-rail grid min-w-0 grid-cols-1 gap-4' aria-label='내 결과'>
          <MyResultsRail view={body.mine} highlight={highlight} />
          {sameDay}
        </aside>
        <Main body={body} scope={scope} auctionId={auctionId} highlight={highlight} />
        <div className='post-past min-w-0'>
          <PastAwardsMini view={past} mark={pastMark} />
        </div>
      </div>
    </div>
  );
}
