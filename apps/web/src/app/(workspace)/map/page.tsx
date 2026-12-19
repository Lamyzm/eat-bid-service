/**
 * @module 책임: 공고 지도 route에서 첫 읽기를 Suspense 안에서 실행하고, 소식 줄 첫 쪽과 처음 고른 칸의 업체 표를 브라우저 캐시로 넘긴 뒤 화면을
 * 조립한다(PDR-0033).
 */
import { HydrationBoundary } from '@tanstack/react-query';
import { NuqsAdapter } from 'nuqs/adapters/next/app';
import { createLoader } from 'nuqs/server';
import { Suspense } from 'react';

import type { PrivateWorkspaceScope } from '@/api/account';
import {
  getCurrentSessionFromServer,
  getMyAreasOverviewFromServer,
  listMyAreaAwardsFromServer,
  myResultsQueryKeys,
  type CurrentSessionRead
} from '@/api/account/server';
import {
  areaPaneQueryKeys,
  getAreaTileMapFromServer,
  listAreaPaneWinnersFromServer
} from '@/api/analysis/server';
import { dehydrateServerReads } from '@/shell/providers/server-hydration';
import { constructMetadata } from '@/shell/site/metadata';

import { NoticeMapScreen } from './_components/notice-map-screen';
import { NoticeMapScreenSkeleton } from './_components/notice-map-screen-skeleton';
import { presentTileMap, selectedTileOf } from './_map/utils/present-tile-map';
import { mapSearchParsers } from './_utils/map-search';
import { loadNoticeMap, type NoticeMapPageView } from './load-notice-map';

export const metadata = constructMetadata({ title: '공고 지도' });

type Props = PageProps<'/map'>;
const loadSearch = createLoader(mapSearchParsers);

function scopeOf(read: CurrentSessionRead): PrivateWorkspaceScope | null {
  if (read.kind !== 'session' || read.response.state !== 'active') return null;
  return {
    principalId: read.response.principalId,
    workspaceId: read.response.workspace.workspaceId
  };
}

/** 처음 보이는 칸의 업체 표를 미리 읽는다 — 화면이 같은 칸을 고르므로 판이 뼈대 없이 선다. 못 읽으면 브라우저가 다시 읽는다. */
async function firstWinners(
  view: NoticeMapPageView,
  search: { map: string | null; area: string | null }
) {
  if (view.kind !== 'ready') return null;
  const model = presentTileMap(view.tileMap, new Map(Object.entries(view.mine)));
  const key =
    search.map !== null && model.grids.has(search.map) ? search.map : model.defaultGridKey;
  const grid = model.grids.get(key);
  const tile = grid === undefined ? null : selectedTileOf(grid, search.area);
  if (tile === null) return null;
  const data = await listAreaPaneWinnersFromServer(tile.areaId).catch(() => null);
  return data === null ? null : { queryKey: areaPaneQueryKeys.winners(tile.areaId), data };
}

async function NoticeMapLoader({ searchParams }: Props) {
  const search = await loadSearch(searchParams);
  const [view, session] = await Promise.all([
    loadNoticeMap({
      readTileMap: getAreaTileMapFromServer,
      readMyAreas: () => getMyAreasOverviewFromServer({ period: '12m' }),
      readAwards: () => listMyAreaAwardsFromServer([])
    }),
    getCurrentSessionFromServer()
  ]);
  const scope = scopeOf(session);
  const winners = await firstWinners(view, search);
  const state =
    view.kind !== 'ready' || scope === null
      ? undefined
      : dehydrateServerReads([
          {
            queryKey: myResultsQueryKeys.awards(scope, []),
            data: { pages: [{ kind: 'awards', response: view.awards }], pageParams: [null] }
          },
          ...(winners === null ? [] : [winners])
        ]);
  return (
    <NuqsAdapter>
      <HydrationBoundary state={state}>
        <NoticeMapScreen view={view} scope={scope} />
      </HydrationBoundary>
    </NuqsAdapter>
  );
}

// searchParams를 page 최상위에서 await하면 static shell이 사라진다(ADR 0028). Suspense 안 loader에서만 읽는다.
export default function NoticeMapPage(props: Props) {
  return (
    <Suspense fallback={<NoticeMapScreenSkeleton />}>
      <NoticeMapLoader {...props} />
    </Suspense>
  );
}
