/** @module 책임: `다음 개찰까지` 칸을 판에 놓는다 — 갈래에 맞는 제목, 펼칠 것이 있는지, 펼친 내용을 미리 받기. */
'use client';

import { instantMilliseconds } from '@/shared/lib/instant-clock';
import { BoardTile } from '@/shared/ui/expand-board/board-tile';
import { lazyFull } from '@/shared/ui/expand-board/lazy-full';

import { ReadFace } from '@/app/(workspace)/home/_components/read-face';
import { useHome } from '@/app/(workspace)/home/_hooks/use-home';
import { useUnread } from '@/app/(workspace)/home/_hooks/use-unread';
import { lastCollected } from '@/app/(workspace)/home/_utils/last-collected';
import { homeBuilt } from '@/app/(workspace)/home/_utils/refresh-mark';
import { clockFullTitle, clockTitle, clockView } from '../utils/opening-clock';
import { CLOCK_TILE } from '../utils/tile';
import { ClockFace } from './clock-face';

const ClockFull = lazyFull(() => import('./clock-full'));

export function ClockTile() {
  const state = useHome();
  const home = state.kind === 'ready' ? state.value : null;
  const unread = useUnread(home === null ? null : homeBuilt(home));
  const [resultsSince = null] = lastCollected(unread.counted.marks, ['results']);
  const view = home === null ? null : clockView(home);
  const refreshing = state.kind === 'ready' && state.refreshing;
  const openingDay = view !== null && 'openingDay' in view ? view.openingDay : null;
  return (
    <BoardTile
      {...CLOCK_TILE}
      title={view === null ? CLOCK_TILE.title : clockTitle(view)}
      fullTitle={
        home === null || view === null
          ? undefined
          : clockFullTitle(view, instantMilliseconds(home.basis.asOf), !refreshing)
      }
      onIntent={ClockFull.preload}
      full={
        home === null || openingDay === null ? null : (
          <ClockFull
            openingDay={openingDay}
            businessIds={home.businesses.map(({ businessId }) => businessId)}
            connected={view?.kind === 'opening-day'}
            asOf={home.basis.asOf}
            unreadLanes={unread.lanes}
            refreshing={refreshing}
          />
        )
      }
    >
      <ReadFace state={state}>
        {(value) => (
          <ClockFace home={value} unreadLanes={unread.lanes} resultsSince={resultsSince} />
        )}
      </ReadFace>
    </BoardTile>
  );
}
