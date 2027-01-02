/** @module 책임: 넣을 공고의 바탕 칸을 판에 놓는다. 다른 칸을 보는 동안에는 이 조건의 공고 수와 다음 마감만 남고, 돌아오면 고르던 공고와 사업장이 그대로 있다. */
'use client';

import { useState, type ReactNode } from 'react';

import { BoardTile } from '@/shared/ui/expand-board/board-tile';
import { useBoard } from '@/shared/ui/expand-board/expand-board';

import { ReadFace } from '@/app/(workspace)/work/_components/read-face';
import { useNoticeSummary } from '@/app/(workspace)/work/_hooks/use-notice-summary';
import { useViewedFirm } from '../hooks/use-viewed-firm';
import { NOTICES_TILE } from '../utils/tile';
import { NoticeTools } from './notice-tools';
import { NoticesFace } from './notices-face';
import { NoticesFull, type PickedBusiness } from './notices-full';

/** 첫 화면의 주인공이라 펼친 내용을 나눠 받지 않는다. */
export function NoticesTile({
  pickArea,
  otherAreas,
  firmNames,
  replacedBy
}: {
  /** 최근 넣은 지역이 없는 계정에 보이는 `지역 고르기` 단추다. 지역 칸이 없으면 주지 않는다. */
  readonly pickArea?: ReactNode;
  /** 거른 공고가 없을 때 카드 자리에 서는, 공고가 있는 다른 지역이다. 지역 칸이 없으면 주지 않는다. */
  readonly otherAreas?: ReactNode;
  /** 사업장마다의 값을 열로 세울 때 그 열 위에 서는 이름이다. */
  readonly firmNames?: ReactNode;
  /** 이 목록 대신 같은 자리에 서는 칸이다. 그 칸이 열린 동안 이 칸은 옆으로 밀려나지 않고 사라진다. */
  readonly replacedBy?: string;
}) {
  const summary = useNoticeSummary();
  const { openId } = useBoard();
  // 펼친 내용은 다른 칸을 보는 동안 사라진다. 돌아왔을 때 남아 있어야 하는 두 가지를 여기서 갖는다.
  const viewed = useViewedFirm();
  const [picked, pick] = useState<PickedBusiness | null>(null);
  if (replacedBy !== undefined && openId === replacedBy) return null;
  return (
    <BoardTile
      {...NOTICES_TILE}
      full={
        <NoticesFull
          tools={<NoticeTools pickArea={pickArea} />}
          otherAreas={otherAreas}
          firmNames={firmNames}
          viewed={viewed}
          picked={picked}
          onPick={pick}
        />
      }
    >
      <ReadFace state={summary}>
        {({ total, facets, filter: { search } }) => (
          <NoticesFace total={total} hours={search.hour === null ? facets.closingHours : null} />
        )}
      </ReadFace>
    </BoardTile>
  );
}
