/** @module 책임: `전국 현황판` 칸을 판에 놓는다 — 접힌 모습과 펼친 판이 같은 지역별 건수를 쓰고, 펼친 내용과 첫 목록은 손이 갈 때 미리 받는다. */
'use client';

import { BoardTile } from '@/shared/ui/expand-board/board-tile';
import { lazyFull } from '@/shared/ui/expand-board/lazy-full';

import { ReadFace } from '@/app/(workspace)/home/_components/read-face';
import { useHome } from '@/app/(workspace)/home/_hooks/use-home';
import { useUnread } from '@/app/(workspace)/home/_hooks/use-unread';
import { lastCollected } from '@/app/(workspace)/home/_utils/last-collected';
import { usePrepareFeed } from '../hooks/use-feed';
import { regionsBuilt, useRegions } from '../hooks/use-regions';
import { NATIONAL_TILE } from '../utils/tile';
import { NationalFace, NationalFaceSkeleton } from './national-face';
import './national.css';
// 아래 둘은 펼친 모습에만 쓴다. 펼친 내용의 파일에서 부르면 서버가 보낸 HTML에 실리지 않아, 펼친 채 새로고침할 때 화면이 한 번 밀린다.
import './sigungu-tiles.css';
import './feed.css';

const NationalFull = lazyFull(() => import('./national-full'));

export function NationalTile() {
  const state = useRegions();
  const home = useHome();
  const unread = useUnread(state.kind === 'ready' ? regionsBuilt(state.value) : null);
  const unreadSince = lastCollected(unread.counted.marks, unread.counted.lanes);
  const prepareFeed = usePrepareFeed();
  const homeSido = home.kind === 'ready' ? (home.value.region?.sido.codeValueId ?? null) : null;
  return (
    <BoardTile
      {...NATIONAL_TILE}
      skeleton={<NationalFaceSkeleton />}
      onIntent={() => {
        NationalFull.preload();
        prepareFeed();
      }}
      full={
        state.kind === 'ready' ? (
          <NationalFull regions={state.value} unreadLanes={unread.lanes} homeSido={homeSido} />
        ) : null
      }
    >
      <ReadFace state={state} skeleton={<NationalFaceSkeleton />}>
        {(regions) => (
          <NationalFace regions={regions} unreadLanes={unread.lanes} unreadSince={unreadSince} />
        )}
      </ReadFace>
    </BoardTile>
  );
}
