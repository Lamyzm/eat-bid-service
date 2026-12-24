/** @module 책임: 이 공고 칸을 판에 놓는다. 제목은 기준 사업장의 이름이고, 명단이 나온 공고면 등수와 돋보기를 보이며 펼치면 명단이 나온다. */
'use client';

import { BoardTile } from '@/shared/ui/expand-board/board-tile';
import { lazyFull } from '@/shared/ui/expand-board/lazy-full';

import { ReadFace } from '@/app/(workspace)/auctions/[auctionId]/_components/read-face';
import { useNoticeRoster } from '../hooks/use-notice-roster';
import { ROSTER_TILE } from '../utils/tile';
import { RosterFace } from './roster-face';

const RosterFull = lazyFull(() => import('./roster-full'));

export function RosterTile() {
  const { roster, standing, floor, floorRate, values } = useNoticeRoster();
  return (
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
          />
        )}
      </ReadFace>
    </BoardTile>
  );
}
