/** @module 책임: 한 시도의 시군구를 실제 위치대로 놓은 타일로 그린다. 여러 곳을 켜고 끌 수 있고, 모두 끄면 그 시도 전체다. */
'use client';

import type { CSSProperties } from 'react';

import { formatCount, groupDigits } from '@/shared/lib/number-format';
import { ToggleGroup, ToggleGroupItem } from '@/shared/ui/toggle-group';

import type { SigunguBoard, SigunguTile } from '../utils/present-regions';
import type { RegionPick } from '../utils/region-pick';
import { MapHead, WholeButton } from './map-head';
import './sigungu-tiles.css';

export function SigunguPicker({
  board: { sidoName, columns, rows, tiles, unknown },
  pick: { scope, sigungus },
  onSido,
  onSigungus
}: {
  readonly board: SigunguBoard;
  readonly pick: RegionPick;
  readonly onSido: () => void;
  readonly onSigungus: (sigungus: readonly string[]) => void;
}) {
  return (
    <div data-slot='sigungu-picker'>
      <MapHead unknown={unknown} noun='시군구'>
        <WholeButton pressed={scope === 'sido' && sigungus.length === 0} onClick={onSido}>
          {sidoName} 전체
        </WholeButton>
      </MapHead>
      <ToggleGroup
        multiple
        data-slot='sigungu-tiles'
        aria-label={`${sidoName} 시군구 고르기`}
        value={scope === 'sido' ? [...sigungus] : []}
        onValueChange={onSigungus}
        style={{ '--columns': columns, '--rows': rows } as CSSProperties}
      >
        {tiles.map((tile) => (
          <Tile key={tile.id} tile={tile} />
        ))}
      </ToggleGroup>
    </div>
  );
}

function Tile({
  tile: { id, name, shortName, count, seat, heat }
}: {
  readonly tile: SigunguTile;
}) {
  return (
    <ToggleGroupItem
      value={id}
      data-slot='sigungu-tile'
      data-heat={count === 0 ? 'none' : heat.full ? 'full' : 'soft'}
      aria-label={`${name} ${formatCount(count)}`}
      style={
        { gridRow: seat.row, gridColumn: seat.column, '--strength': heat.strength } as CSSProperties
      }
      className='pressable relative isolate h-auto min-w-0 cursor-pointer flex-col gap-0 overflow-hidden rounded-nav p-0 hover:bg-transparent aria-pressed:bg-transparent'
    >
      <span data-slot='sigungu-name'>{shortName}</span>
      <span data-slot='sigungu-count'>{count === 0 ? '–' : groupDigits(count)}</span>
    </ToggleGroupItem>
  );
}
