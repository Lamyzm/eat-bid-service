/** @module 책임: `오늘 올라온 공고` 칸의 기본 모습(건수, 들어가는 만큼의 최근 공고)을 그리고 펼친 모습을 누를 때 받게 한다. */
'use client';

import { groupDigits } from '@/shared/lib/number-format';
import { BoardTile } from '@/shared/ui/expand-board/board-tile';
import { lazyFull } from '@/shared/ui/expand-board/lazy-full';
import { TileFigure, TileList, TileNumber } from '@/shared/ui/expand-board/tile-face';

import { NEW_NOTICES, NOTICE_TOTAL } from '../utils/new-notices';

const NoticesFull = lazyFull(() => import('./notices-full'));

export function NoticesTile() {
  return (
    <BoardTile
      id='notices'
      title='오늘 올라온 공고'
      fullTitle={`오늘 올라온 공고 ${groupDigits(NOTICE_TOTAL)}건`}
      tone='grey'
      onIntent={NoticesFull.preload}
      full={<NoticesFull />}
    >
      <TileNumber unit='건'>{groupDigits(NOTICE_TOTAL)}</TileNumber>
      <TileFigure>
        <TileList>
          {NEW_NOTICES.slice(0, 7).map((notice) => (
            <li key={notice.key} className='grid border-t border-tile-line py-2 text-label'>
              <strong className='truncate font-bold'>{notice.school}</strong>
              <span className='truncate text-tile-sub'>
                {notice.region}, {notice.opens}
              </span>
            </li>
          ))}
        </TileList>
      </TileFigure>
    </BoardTile>
  );
}
