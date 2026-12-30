/**
 * @module 책임: 고객 한 명의 사업장을 칸으로 그린다 — 등록한 사업장은 누르면 오른쪽 판에 펼치고, 칸 수를 넘은 사업장은 노란 칸, 남은 칸은 점선이다
 * (PDR-0044).
 */
'use client';

import type { Temporal } from '@eatbid/domain';

import { businessNumberText, momentText } from '@/app/(admin)/admin/_utils/operator-text';
import { cn } from '@/shared/lib/cn';
import { ToggleGroup, ToggleGroupItem } from '@/shared/ui/toggle-group';
import { ToneTag } from '@/shared/ui/tone-tag';

import { MAX_EMPTY_TILES, type BusinessTile } from '../utils/present-tiles';

const GRID =
  'grid w-full auto-rows-fr grid-cols-2 items-stretch gap-2.5 @min-[38rem]/tiles:grid-cols-3 @min-[52rem]/tiles:grid-cols-[repeat(auto-fill,minmax(13.5rem,1fr))]';
// 넣을 지역 표시는 늦게 온다. 네 줄이 들어가는 높이로 두고 위에서부터 채워, 표시가 붙어도 칸이 커지거나 글이 움직이지 않는다.
const TILE = 'min-h-26 rounded-panel px-3.5 py-3';

interface BusinessTilesProps {
  readonly tiles: readonly BusinessTile[];
  readonly emptyCount: number;
  readonly openId: string | null;
  readonly onOpen: (registeredBusinessId: string) => void;
  readonly today: Temporal.PlainDate;
}

export function BusinessTiles({ tiles, emptyCount, openId, onOpen, today }: BusinessTilesProps) {
  return (
    <div className='@container/tiles'>
      <ToggleGroup
        aria-label='사업장'
        value={openId === null ? [] : [openId]}
        // 고른 칸을 다시 누르면 빈 배열이 온다. 판은 늘 한 곳을 펼치므로 무시한다.
        onValueChange={([next]) => {
          if (typeof next === 'string') onOpen(next);
        }}
        className={GRID}
      >
        {tiles.map((tile) => (
          <Tile key={tile.business.registeredBusinessId} tile={tile} today={today} />
        ))}
        <EmptyTiles count={emptyCount} />
      </ToggleGroup>
    </div>
  );
}

function Tile({
  tile: { business, over, flags },
  today
}: {
  readonly tile: BusinessTile;
  readonly today: Temporal.PlainDate;
}) {
  return (
    <ToggleGroupItem
      value={business.registeredBusinessId}
      className={cn(
        TILE,
        'pressable grid h-auto w-full min-w-0 content-start justify-normal justify-items-start gap-0 bg-panel text-left ring-1 ring-line ring-inset hover:bg-surface hover:text-ink-1 aria-pressed:bg-brand-weak aria-pressed:text-ink-1 aria-pressed:ring-2 aria-pressed:ring-brand',
        over &&
          // 바탕은 `초과` 태그보다 옅다. 같은 색이면 태그가 바탕에 묻힌다.
          'bg-caution-weak/40 ring-(--eb-tile-amber-mark) hover:bg-caution-weak/60 aria-pressed:bg-caution-weak/40'
      )}
    >
      <span className='flex w-full min-w-0 items-center gap-1.5'>
        <b className='truncate text-subhead font-bold'>{business.label ?? '상호 모름'}</b>
        {over ? <ToneTag tone='caution'>초과</ToneTag> : null}
      </span>
      <span className='text-label font-medium text-ink-2 tabular-nums'>
        {businessNumberText(business.businessNumber)}
      </span>
      {over ? (
        <span className='text-table font-semibold tabular-nums'>
          {momentText(business.registeredAt, today)} 등록
        </span>
      ) : null}
      {flags.map((flag) => (
        <span
          key={flag.text}
          className={cn('text-table font-semibold', flag.kind === 'caution' && 'text-caution')}
        >
          {flag.text}
        </span>
      ))}
    </ToggleGroupItem>
  );
}

function EmptyTiles({ count }: { readonly count: number }) {
  if (count === 0) return null;
  const separate = count <= MAX_EMPTY_TILES;
  return Array.from({ length: separate ? count : 1 }, (_, index) => (
    <span
      key={index}
      className={cn(
        TILE,
        'grid place-items-center border-2 border-dashed border-line text-control text-ink-3 tabular-nums'
      )}
    >
      {separate ? '빈 칸' : `빈 칸 ${count}`}
    </span>
  ));
}
