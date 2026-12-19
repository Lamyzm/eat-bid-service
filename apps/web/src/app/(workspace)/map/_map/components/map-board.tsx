/**
 * @module 책임: 공고 지도 오른쪽 판을 조립한다 — 판 머리(칸 지도 제목·내 시도/전국 시도 탭), 칸 지도와 범례·근거 한 줄, 고른 지역 판(확정 시안
 * A의 `.a-map`). 칸 지도 응답을 표시 모델로 한 번 옮기고 고름은 주소가 갖는다.
 */
'use client';

import { useMemo } from 'react';

import type { AreaTileMapV1Response } from '@/api/analysis';
import { cn } from '@/shared/lib/cn';
import { Tabs, TabsList, TabsTrigger } from '@/shared/ui/tabs';

import { useMapSelection } from '../hooks/use-map-selection';
import {
  NATIONAL_KEY,
  presentTileMap,
  TILE_LEGEND,
  tabsWith,
  type TileGridView
} from '../utils/present-tile-map';
import { AreaPane } from './area-pane';
import { TileGrid } from './tile-grid';

export function MapBoard({
  tileMap,
  mine
}: {
  readonly tileMap: AreaTileMapV1Response;
  readonly mine: Readonly<Record<string, number>>;
}) {
  const model = useMemo(
    () => presentTileMap(tileMap, new Map(Object.entries(mine))),
    [tileMap, mine]
  );
  const selection = useMapSelection(model);
  const grid = model.grids.get(selection.gridKey);
  if (grid === undefined) return null;
  const national = grid.key === NATIONAL_KEY;
  return (
    <section
      aria-labelledby='map-board-title'
      data-slot='map-board'
      className='map-board rounded-panel bg-panel shadow-panel'
    >
      <div className='map-board-main'>
        <div className='flex flex-wrap items-center justify-between gap-2 px-4 pt-3.5 pb-2'>
          <h2 id='map-board-title' className='text-label font-bold text-ink-1'>
            {grid.title} · 지난 30일 낙찰 공고
          </h2>
          <Tabs
            value={selection.gridKey}
            onValueChange={(value) => selection.openGrid(String(value))}
          >
            <TabsList variant='sm' aria-label='칸 지도 고르기'>
              {tabsWith(model, selection.gridKey).map((key) => (
                <TabsTrigger key={key} value={key}>
                  {model.grids.get(key)?.tabLabel}
                </TabsTrigger>
              ))}
            </TabsList>
          </Tabs>
        </div>
        <div className='px-4 pt-1'>
          <TileGrid
            grid={grid}
            selectedId={selection.tile?.areaId ?? null}
            onSelect={selection.selectTile}
          />
        </div>
        <MapEvidence grid={grid} period={model.period} national={national} />
      </div>
      {selection.tile === null ? null : (
        <AreaPane
          tile={selection.tile}
          isSido={national}
          onOpenSido={() => {
            if (selection.tile !== null && model.grids.has(selection.tile.areaId))
              selection.openGrid(selection.tile.areaId);
          }}
        />
      )}
    </section>
  );
}

function MapEvidence({
  grid,
  period,
  national
}: {
  readonly grid: TileGridView;
  readonly period: string | null;
  readonly national: boolean;
}) {
  return (
    <div className='flex flex-col gap-1.5 px-4 pt-2 pb-3.5 text-label text-ink-3'>
      <ul
        className='flex flex-wrap items-center gap-x-2.5 gap-y-1 text-ink-2'
        aria-label='칸 색 범례'
      >
        {TILE_LEGEND.map((entry) => (
          <li key={entry.step} className='inline-flex items-center gap-1'>
            <i aria-hidden className={cn('map-legend-swatch', `map-tile-${entry.step}`)} />
            {entry.label}
          </li>
        ))}
      </ul>
      <p>
        {national
          ? '칸 숫자는 그 시도 안 업체가 넣을 수 있었던 낙찰 공고 수예요.'
          : '칸 숫자는 그 지역 업체가 넣을 수 있었던 낙찰 공고 수예요.'}{' '}
        굵은 테두리는 내 사업장이 넣는 지역이에요.
        {grid.whole === null
          ? null
          : ` ${grid.tabLabel} 전체 업체가 넣을 수 있었던 공고 ${grid.whole.countText}은 칸 숫자에서 뺐어요.`}
        {period === null ? null : ` ${period}.`}
      </p>
    </div>
  );
}
