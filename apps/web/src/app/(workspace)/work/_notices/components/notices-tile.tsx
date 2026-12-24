/** @module 책임: 넣을 공고의 바탕 칸을 판에 놓는다. 다른 칸을 보는 동안에는 이 조건의 공고 수만 남고, 돌아오면 고르던 공고가 그대로 있다. */
'use client';

import { useState, type ReactNode } from 'react';

import { groupDigits } from '@/shared/lib/number-format';
import { BoardTile } from '@/shared/ui/expand-board/board-tile';
import { TileNumber } from '@/shared/ui/expand-board/tile-face';

import { ReadFace } from '@/app/(workspace)/work/_components/read-face';
import { useNoticeSummary } from '@/app/(workspace)/work/_hooks/use-notice-summary';
import { NOTICES_TILE } from '../utils/tile';
import { NoticeTools } from './notice-tools';
import { NoticesFull } from './notices-full';

/** 첫 화면의 주인공이라 펼친 내용을 나눠 받지 않는다. */
export function NoticesTile({
  pickArea
}: {
  /** 최근 넣은 지역이 없는 계정에 보이는 `지역 고르기` 단추다. 지역 칸이 없으면 주지 않는다. */
  readonly pickArea?: ReactNode;
}) {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const summary = useNoticeSummary();
  return (
    <BoardTile
      {...NOTICES_TILE}
      full={
        <NoticesFull
          tools={<NoticeTools pickArea={pickArea} />}
          selectedId={selectedId}
          onSelect={setSelectedId}
        />
      }
    >
      <ReadFace state={summary}>
        {({ total }) => <TileNumber unit='건'>{groupDigits(total)}</TileNumber>}
      </ReadFace>
    </BoardTile>
  );
}
