/**
 * @module 책임: 같은 크기 칸 지도 하나를 그린다 — 칸마다 이름·낙찰 공고 수·칠 단계, 내 지역 테두리와 `내 지역` 표지, 고른 칸 윤곽. 칸을
 * 누르면 고름을 위로 알린다. 칸 자리는 응답의 행·열이고 여기서 배치를 정하지 않는다.
 */
'use client';

import { cn } from '@/shared/lib/cn';
import { groupDigits } from '@/shared/lib/number-format';

import type { TileGridView, TileView } from '../utils/present-tile-map';

export function TileGrid({
  grid,
  selectedId,
  onSelect
}: {
  readonly grid: TileGridView;
  readonly selectedId: string | null;
  readonly onSelect: (tile: TileView) => void;
}) {
  return (
    <div
      role='group'
      aria-label={`${grid.title} 칸 지도`}
      data-slot='tile-grid'
      className='map-tiles'
      style={{ gridTemplateColumns: `repeat(${grid.columns}, minmax(0, 1fr))` }}
    >
      {grid.tiles.map((tile) => {
        const mine = tile.myBusinessCount > 0;
        return (
          <button
            key={tile.areaId}
            type='button'
            aria-pressed={tile.areaId === selectedId}
            aria-label={`${tile.fullName} 낙찰 공고 ${tile.countText}${mine ? ', 내 지역' : ''}`}
            data-step={tile.step}
            data-mine={mine || undefined}
            onClick={() => onSelect(tile)}
            className={cn('map-tile', `map-tile-${tile.step}`)}
            style={{ gridRow: tile.row + 1, gridColumn: tile.column + 1 }}
          >
            <span className='map-tile-name'>{tile.name}</span>
            {mine ? <span className='map-tile-mine'>내 지역</span> : null}
            <span className='map-tile-count'>{groupDigits(tile.count)}</span>
          </button>
        );
      })}
    </div>
  );
}
