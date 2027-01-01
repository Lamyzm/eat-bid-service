/** @module 책임: 업체 한 곳의 사실을 담는 색 칸의 바탕, 모서리, 안쪽 여백과 제목 자리를 그린다(#1689). */
import type { ReactNode } from 'react';

import { cn } from '@/shared/lib/cn';
// 칸 색(`data-tile-tone`)을 정하는 곳이다.
import '@/shared/ui/expand-board/expand-board.css';

export function FirmTile({
  tone,
  title,
  className,
  children
}: {
  readonly tone: 'blue' | 'amber' | 'sky';
  /** 파란 칸은 업체 이름이 곧 제목이라 넘기지 않는다. */
  readonly title?: string;
  readonly className?: string;
  readonly children: ReactNode;
}) {
  return (
    <div
      data-tile-tone={tone}
      className={cn(
        '@container/tile flex min-w-0 flex-col overflow-hidden rounded-[24px] bg-tile-ground px-4.5 py-4 text-tile-ink max-sm:px-4 max-sm:py-3.5',
        className
      )}
    >
      {title === undefined ? null : <h3 className='text-subhead font-bold'>{title}</h3>}
      {children}
    </div>
  );
}

/** 칸의 큰 수와 단위다. */
export function TileNumber({ value, unit }: { readonly value: string; readonly unit: string }) {
  return (
    <p className='text-stat leading-tight font-extrabold tracking-tight whitespace-nowrap tabular-nums @max-[12rem]/tile:text-title'>
      {value}
      <span className='text-subhead font-bold tracking-normal'>{unit}</span>
    </p>
  );
}
