/** @module 책임: 지도와 타일 위의 머리 줄 — 그 지역 전체로 돌아가는 단추와, 지도에 놓지 못한 건수 — 을 그린다. */
import type { ReactNode } from 'react';

import { formatCount } from '@/shared/lib/number-format';
import { Button } from '@/shared/ui/button';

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
    <p
      data-slot='unplaced-count'
      className='min-w-0 truncate text-label text-tile-sub tabular-nums'
    >
      {noun} 미표시 {formatCount(count)}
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
      className='h-9 rounded-nav bg-(--eb-tile-open) px-3 text-subhead font-bold text-tile-ink hover:bg-panel hover:text-tile-ink focus-visible:ring-2 focus-visible:ring-brand aria-pressed:bg-tile-ink aria-pressed:text-tile-ground'
    >
      {children}
    </Button>
  );
}
