/** @module 책임: 명단이 나온 공고의 첫 칸을 판에 놓는다. 제목은 기준 사업장의 이름이고, 펼치면 점이 명단의 업체 옆으로 옮겨 간다. */
'use client';

import { BoardTile } from '@/shared/ui/expand-board/board-tile';
import { useBoard } from '@/shared/ui/expand-board/expand-board';
import { lazyFull } from '@/shared/ui/expand-board/lazy-full';

import { BusinessCells } from '@/app/(workspace)/auctions/[auctionId]/_components/business-cells';
import { NoticeStripSkeleton } from '@/app/(workspace)/auctions/[auctionId]/_components/notice-strip';
import { ReadFace } from '@/app/(workspace)/auctions/[auctionId]/_components/read-face';
import { useNoticeRoster } from '../hooks/use-notice-roster';
import { useResultCells } from '../hooks/use-result-cells';
import { resultTally } from '../utils/result-cells';
import { ROSTER_TILE } from '../utils/tile';
import { RosterFace } from './roster-face';
import { RosterFlight } from './roster-flight';

const RosterFull = lazyFull(() => import('./roster-full'));

export function RosterTile() {
  const { openId, open } = useBoard();
  const { roster, standing, pick, floor, floorRate, absent, values } = useNoticeRoster();
  const cells = useResultCells();
  const hasReceived = cells.some(({ note }) => note?.tone === 'received');
  const title = standing?.name ?? ROSTER_TILE.title;
  const standingId = standing?.businessId ?? null;
  return (
    <>
      <BoardTile
        {...ROSTER_TILE}
        title={title}
        fullTitle='명단 돋보기'
        onIntent={RosterFull.preload}
        full={roster.kind === 'ready' ? <RosterFull /> : null}
      >
        <ReadFace state={roster} skeleton={<NoticeStripSkeleton />}>
          {(rows) => (
            <RosterFace
              title={title}
              rows={rows}
              standingId={standingId}
              floor={floor}
              floorRate={floorRate}
              absent={absent}
              received={values.received?.rate ?? null}
              isTall={hasReceived}
              side={
                cells.length === 0 ? null : (
                  <BusinessCells
                    cells={cells}
                    standingId={standingId}
                    label={
                      hasReceived ? '사업장마다 넣은 값, 등수, 추천' : '사업장마다 넣은 값과 등수'
                    }
                    words={
                      <>
                        <span>넣은 값</span>
                        {hasReceived ? <span data-offer>추천</span> : null}
                      </>
                    }
                    tally={resultTally(rows, floor !== null)}
                    onPick={pick}
                    onMore={() => open(ROSTER_TILE.id)}
                  />
                )
              }
            />
          )}
        </ReadFace>
      </BoardTile>
      <RosterFlight
        view={openId === null ? 'face' : openId === ROSTER_TILE.id ? 'full' : 'aside'}
      />
    </>
  );
}
