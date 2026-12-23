/** @module 책임: 지도와 타일 위의 머리 줄 — 그 지역 전체로 돌아가는 단추와, 지도에 놓지 못한 건수 — 을 그린다. */
import type { ReactNode } from 'react';

import { cn } from '@/shared/lib/cn';
import { formatCount } from '@/shared/lib/number-format';
import { Button } from '@/shared/ui/button';

import { TILE_FOCUS } from '../utils/tile-focus';

export function MapHead({
  unknown,
  noun,
  children
}: {
  readonly unknown: number;
  /** 무엇을 읽지 못했는가다. */
  readonly noun: '지역' | '시군구';
  /** 전체로 돌아가는 단추다. */
  readonly children: ReactNode;
}) {
  return (
    <div data-slot='map-head'>
      {children}
      <UnplacedCount count={unknown} noun={noun} />
    </div>
  );
}

/** 지도나 타일에 놓지 못한 건수다. 없으면 그리지 않는다. */
export function UnplacedCount({
  count,
  noun
}: {
  readonly count: number;
  readonly noun: '지역' | '시군구';
}) {
  if (count === 0) return null;
  return (
    <p data-slot='unplaced-count' className='min-w-0 text-label text-tile-sub tabular-nums'>
      {/* 자리가 모자라면 이름을 줄이고 건수는 남긴다. */}
      <span className='min-w-0 truncate'>{noun} 미표시</span>{' '}
      <span className='shrink-0'>{formatCount(count)}</span>
    </p>
  );
}

/** 지역을 좁힌 뒤 전체로 되돌리는 단추다. */
export function WholeButton({
  pressed,
  onClick,
  children
}: {
  readonly pressed: boolean;
  readonly onClick: () => void;
  readonly children: ReactNode;
}) {
  return (
    <Button
      variant='ghost'
      size='chip'
      aria-pressed={pressed}
      onClick={onClick}
      className={cn(
        'h-9 rounded-nav bg-(--eb-tile-open) px-3 text-subhead font-bold text-tile-ink hover:bg-panel hover:text-tile-ink aria-pressed:bg-tile-ink aria-pressed:text-tile-ground max-lg:h-11',
        TILE_FOCUS
      )}
    >
      {children}
    </Button>
  );
}
