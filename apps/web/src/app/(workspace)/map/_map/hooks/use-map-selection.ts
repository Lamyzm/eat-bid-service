/**
 * @module 책임: 공고 지도의 보고 있는 칸 지도와 고른 칸을 주소에 두고 읽고 바꾼다. 둘 다 이미 받은 칸 지도 응답 안에서 고르므로 서버를 다시
 * 부르지 않고(shallow) 뒤로 가기가 고름마다 쌓이지 않게 바꿔 끼운다.
 */
'use client';

import { useQueryStates } from 'nuqs';

import { mapSearchParsers } from '@/app/(workspace)/map/_utils/map-search';
import { selectedTileOf, type TileMapModel, type TileView } from '../utils/present-tile-map';

export interface MapSelection {
  readonly gridKey: string;
  readonly tile: TileView | null;
  readonly openGrid: (key: string) => void;
  readonly selectTile: (tile: TileView) => void;
}

export function useMapSelection(model: TileMapModel): MapSelection {
  const [search, setSearch] = useQueryStates(mapSearchParsers, { history: 'replace' });
  const gridKey =
    search.map !== null && model.grids.has(search.map) ? search.map : model.defaultGridKey;
  const grid = model.grids.get(gridKey);
  const tile = grid === undefined ? null : selectedTileOf(grid, search.area);
  return {
    gridKey,
    tile,
    // 칸 지도를 바꾸면 앞에서 고른 칸은 다른 판의 칸이라 버린다 — 새 판의 기본 칸(내 지역 먼저)이 고른다.
    openGrid: (key) => void setSearch({ map: key, area: null }),
    selectTile: (next) => void setSearch({ map: gridKey, area: next.areaId })
  };
}
