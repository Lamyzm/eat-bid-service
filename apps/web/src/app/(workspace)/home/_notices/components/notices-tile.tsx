/** @module 책임: `오늘 올라온 공고` 칸을 판에 놓는다 — 펼칠 것이 있는지, 펼친 내용과 품목 수를 손이 갈 때 미리 받기. */
'use client';

import { formatCount } from '@/shared/lib/number-format';
import { BoardTile } from '@/shared/ui/expand-board/board-tile';
import { lazyFull } from '@/shared/ui/expand-board/lazy-full';

import { ReadFace } from '@/app/(workspace)/home/_components/read-face';
import { usePrepareItemCounts, useRecentNotices } from '../hooks/use-recent-notices';
import { NoticesFace } from './notices-face';

const TITLE = '오늘 올라온 공고';
const NoticesFull = lazyFull(() => import('./notices-full'));

export function NoticesTile() {
  const state = useRecentNotices();
  const prepareItemCounts = usePrepareItemCounts();
  const total = state.kind === 'ready' ? state.value.recent.total : 0;
  return (
    <BoardTile
      id='notices'
      title={TITLE}
      fullTitle={`${TITLE} ${formatCount(total)}`}
      tone='grey'
      onIntent={() => {
        NoticesFull.preload();
        if (total > 0) prepareItemCounts();
      }}
      full={total === 0 ? null : <NoticesFull />}
    >
      <ReadFace state={state}>{(read) => <NoticesFace read={read} />}</ReadFace>
    </BoardTile>
  );
}
