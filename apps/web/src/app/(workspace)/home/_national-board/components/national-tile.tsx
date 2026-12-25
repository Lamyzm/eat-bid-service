/** @module 책임: `전국 현황판` 칸을 판에 놓는다 — 접힌 모습과 펼친 판이 같은 지역별 건수를 쓰고, 펼친 내용과 첫 목록은 손이 갈 때 미리 받는다. */
'use client';

import { BoardTile } from '@/shared/ui/expand-board/board-tile';
import { lazyFull } from '@/shared/ui/expand-board/lazy-full';

import { ReadFace } from '@/app/(workspace)/home/_components/read-face';
import { useHome } from '@/app/(workspace)/home/_hooks/use-home';
import { useIntakeMarks } from '@/app/(workspace)/home/_hooks/use-intake-marks';
import { useUnreadLanes } from '@/app/(workspace)/home/_hooks/use-unread-lanes';
import { lastCollected } from '@/app/(workspace)/home/_utils/last-collected';
import { usePrepareFeed } from '../hooks/use-feed';
import { regionsBuilt, useRegions } from '../hooks/use-regions';
import { NATIONAL_TILE } from '../utils/tile';
import { NationalFace } from './national-face';
import './national.css';

const NationalFull = lazyFull(() => import('./national-full'));

export function NationalTile() {
  const state = useRegions();
  const home = useHome();
  const unreadLanes = useUnreadLanes(state.kind === 'ready' ? regionsBuilt(state.value) : null);
  const unreadSince = lastCollected(useIntakeMarks(), unreadLanes);
  const prepareFeed = usePrepareFeed();
  const homeSido = home.kind === 'ready' ? (home.value.region?.sido.codeValueId ?? null) : null;
  return (
    <BoardTile
      {...NATIONAL_TILE}
      onIntent={() => {
        NationalFull.preload();
        prepareFeed();
      }}
      full={
        state.kind === 'ready' ? (
          <NationalFull regions={state.value} unreadLanes={unreadLanes} homeSido={homeSido} />
        ) : null
      }
    >
      <ReadFace state={state}>
        {(regions) => (
          <NationalFace regions={regions} unreadLanes={unreadLanes} unreadSince={unreadSince} />
        )}
      </ReadFace>
    </BoardTile>
  );
}
