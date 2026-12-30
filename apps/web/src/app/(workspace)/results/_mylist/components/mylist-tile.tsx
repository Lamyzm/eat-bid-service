/** @module 책임: `넣은 공고` 칸을 판에 놓는다. 건수는 기간 집계에서, 최근 공고는 목록 첫 쪽에서 온다. */
'use client';

import { BoardTile } from '@/shared/ui/expand-board/board-tile';
import { lazyFull } from '@/shared/ui/expand-board/lazy-full';

import { ReadFace } from '@/app/(workspace)/results/_components/read-face';
import { WideWait } from '@/app/(workspace)/results/_components/wide-full';
import { usePickedPeriods } from '@/app/(workspace)/results/_hooks/use-periods';
import { bothRead } from '@/app/(workspace)/results/_utils/read-state';
import { useNoticePick } from '../hooks/use-notice-pick';
import { useRecentNotices } from '../hooks/use-recent-notices';
import { recentNotices } from '../utils/present-recent';
import { MYLIST_TILE } from '../utils/tile';
import { MylistFace } from './mylist-face';

const MylistFull = lazyFull(() => import('./mylist-full'));

export function MylistTile() {
  const periods = usePickedPeriods();
  const state = bothRead(periods, useRecentNotices());
  const { picked, pick } = useNoticePick();
  const figures = periods.kind === 'ready' ? periods.value.total.figures : null;
  return (
    <BoardTile
      {...MYLIST_TILE}
      onIntent={MylistFull.preload}
      full={
        periods.kind === 'failed' || figures?.entered === 0 ? null : (
          <WideWait layout='duo'>
            <MylistFull figures={figures} firstPick={picked} />
          </WideWait>
        )
      }
    >
      <ReadFace state={state}>
        {([response, rows]) => (
          <MylistFace
            entered={response.total.figures.entered}
            notices={recentNotices(rows)}
            onPick={pick}
          />
        )}
      </ReadFace>
    </BoardTile>
  );
}
