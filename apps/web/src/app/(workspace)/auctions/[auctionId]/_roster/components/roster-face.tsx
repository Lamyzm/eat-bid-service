/** @module 책임: 명단이 나온 공고의 접힌 첫 칸 — 고른 사업장의 등수와 차이, 명단 그림, 사업장마다 넣은 값과 등수 — 을 세 자리에 놓고, 비킨 칸에 남길 줄을 정한다. */
'use client';

import type { ReactNode } from 'react';

import { formatCount, formatValuePercent, groupDigits } from '@/shared/lib/number-format';
import { EntryNumber } from '@/shared/ui/expand-board/entry-number';
import { TileNumber } from '@/shared/ui/expand-board/tile-face';

import { BoardPlot } from '@/app/(workspace)/auctions/[auctionId]/_components/board-plot';
import {
  NoticeStrip,
  StripAside,
  StripLead
} from '@/app/(workspace)/auctions/[auctionId]/_components/notice-strip';
import type { Rate } from '@/app/(workspace)/auctions/[auctionId]/_utils/rate';
import { ownRowIn, type RosterRow } from '@/app/(workspace)/auctions/[auctionId]/_utils/roster';
import { faceWords, type Floor } from '../utils/face-words';
import { spotsOf } from '../utils/spots';
import { StripRoster } from './strip-roster';

export function RosterFace({
  title,
  rows,
  standingId,
  floor,
  floorRate,
  absent,
  received,
  isTall,
  side
}: {
  readonly title: string;
  readonly rows: readonly RosterRow[];
  readonly standingId: string | null;
  readonly floor: Floor | null;
  readonly floorRate: number;
  /** 고른 사업장이 이 공고에 넣지 않았다. */
  readonly absent: boolean;
  /** 고른 사업장이 넣지 않은 이 공고에서 마감 전에 받은 추천이다. */
  readonly received: Rate | null;
  /** 받은 추천이 있는 사업장이 하나라도 있다. 사업장을 바꿔도 큰 글이 오르내리지 않게 추천이 설 줄까지 늘 비워 둔다. */
  readonly isTall: boolean;
  /** 셋째 자리다. 등록한 사업장이 없으면 자리를 두지 않는다. */
  readonly side: ReactNode;
}) {
  const { number, lines } = faceWords({ rows, standingId, floor, absent, received });
  const winner = rows.find(({ won }) => won) ?? null;
  const own = standingId === null ? null : ownRowIn(rows, standingId);
  const spots = spotsOf(rows, standingId, null);
  return (
    <>
      {number.kind === 'place' ? (
        <TileNumber asideOnly unit='등'>
          {groupDigits(number.place)}
        </TileNumber>
      ) : (
        <TileNumber asideOnly>{number.text}</TileNumber>
      )}
      {/* 넣지 않은 사업장이어도 줄의 자리를 둔다. 사업장을 바꿀 때 제목이 오르내리지 않는다. */}
      <StripAside>
        {own === null ? null : <p>넣은 값 {formatValuePercent(own.rate.text)}</p>}
      </StripAside>
      <NoticeStrip isOpened>
        <StripLead title={title} isLong={number.kind === 'word'} isTall={isTall} lines={lines}>
          {number.kind === 'word' ? (
            number.text
          ) : (
            <>
              <EntryNumber followed>{groupDigits(number.place)}</EntryNumber>
              <small>등</small>
            </>
          )}
        </StripLead>
        <div data-slot='notice-roster'>
          <h3>
            명단 {formatCount(rows.length, '곳')}
            {winner === null ? null : <span>{winner.name} 낙찰</span>}
          </h3>
          <div data-slot='notice-plot'>
            <BoardPlot
              label={`명단 ${rows.length}곳과 하한, 낙찰값, ${received === null ? '내 값' : '추천'}의 자리`}
            >
              {({ width, height }) => (
                <StripRoster
                  width={width}
                  height={height}
                  spots={spots}
                  floor={floor?.rate ?? null}
                  floorRate={floorRate}
                  offer={received}
                />
              )}
            </BoardPlot>
          </div>
        </div>
        {side}
      </NoticeStrip>
    </>
  );
}
