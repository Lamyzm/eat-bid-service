/** @module 책임: 한 시도의 시군구를 실제 위치대로 놓은 타일로 그린다. 여러 곳을 켜고 끌 수 있고, 모두 끄면 그 시도 전체다. */
'use client';

import type { CSSProperties } from 'react';

import { groupDigits } from '@/shared/lib/number-format';
import { FlowText } from '@/shared/ui/flow-number';
import { ToggleGroup, ToggleGroupItem } from '@/shared/ui/toggle-group';

import type { SigunguBoard, SigunguTile } from '../utils/present-regions';
import type { RegionPick } from '../utils/region-pick';
import { MapHead, WholeButton } from './map-head';
import './sigungu-tiles.css';

export function SigunguPicker({
  board: { sidoName, columns, rows, tiles, unknown },
  pick: { scope, sigungus },
  unplacedSido,
  onSido,
  onSigungus
}: {
  readonly board: SigunguBoard;
  readonly pick: RegionPick;
  /** 공고지역 시도를 읽지 못한 건수다. 지도를 접은 좁은 자리에서만 여기에 보인다. 지도가 있으면 지도 머리가 같은 말을 한다. */
  readonly unplacedSido: number;
  readonly onSido: () => void;
  readonly onSigungus: (sigungus: readonly string[]) => void;
}) {
  return (
    <div data-slot='sigungu-picker'>
      <MapHead unplaced={{ 지역: unplacedSido, 시군구: unknown }}>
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

/** 0건은 옅은 흰 바탕이다. 나머지는 글자가 읽히게 짙은 바탕과 옅은 바탕 둘로 나눈다. */
function groundOf({ count, heat }: SigunguTile): 'none' | 'full' | 'soft' {
  if (count === 0) return 'none';
  return heat.full ? 'full' : 'soft';
}

function Tile({ tile }: { readonly tile: SigunguTile }) {
  const { id, name, shortName, count, countText, seat, heat } = tile;
  return (
    <ToggleGroupItem
      value={id}
      data-slot='sigungu-tile'
      data-heat={groundOf(tile)}
      aria-label={`${name} ${countText}`}
      style={
        { gridRow: seat.row, gridColumn: seat.column, '--strength': heat.strength } as CSSProperties
      }
      className='pressable relative isolate h-auto min-w-0 cursor-pointer flex-col gap-0 overflow-hidden rounded-nav p-0 hover:bg-transparent aria-pressed:bg-transparent'
    >
      <span data-slot='sigungu-name'>{shortName}</span>
      <span data-slot='sigungu-count'>
        <FlowText>{count === 0 ? '–' : groupDigits(count)}</FlowText>
      </span>
    </ToggleGroupItem>
  );
}
