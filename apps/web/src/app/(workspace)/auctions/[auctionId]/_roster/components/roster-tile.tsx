/** @module 책임: 이 공고 칸을 판에 놓는다. 제목은 기준 사업장의 이름이고, 명단이 나온 공고면 등수와 돋보기를 보이며 펼치면 점이 명단의 업체 옆으로 옮겨 간다. */
'use client';

import { BoardTile } from '@/shared/ui/expand-board/board-tile';
import { useBoard } from '@/shared/ui/expand-board/expand-board';
import { lazyFull } from '@/shared/ui/expand-board/lazy-full';

import { ReadFace } from '@/app/(workspace)/auctions/[auctionId]/_components/read-face';
import { useNoticeRoster } from '../hooks/use-notice-roster';
import { ROSTER_TILE } from '../utils/tile';
import { RosterFace } from './roster-face';
import { RosterFlight } from './roster-flight';

const RosterFull = lazyFull(() => import('./roster-full'));

export function RosterTile() {
  const { openId } = useBoard();
  const { roster, standing, floor, floorRate, values, absent } = useNoticeRoster();
  return (
    <>
      <BoardTile
        {...ROSTER_TILE}
        title={standing?.name ?? ROSTER_TILE.title}
        fullTitle='명단 돋보기'
        onIntent={RosterFull.preload}
        full={roster.kind === 'ready' ? <RosterFull /> : null}
      >
        <ReadFace state={roster}>
          {(rows) => (
            <RosterFace
              rows={rows}
              standingId={standing?.businessId ?? null}
              floor={floor}
              floorRate={floorRate}
              values={values}
              absent={absent}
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
