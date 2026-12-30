/** @module 책임: 접은 칸의 순위 줄 — 자리에 들어가는 만큼만 보이는 목록, 막대 위에 얹힌 순위·이름과 건수 — 를 그린다. */
import type { ReactNode } from 'react';

import { cn } from '@/shared/lib/cn';
import { groupDigits } from '@/shared/lib/number-format';
import { TilePick } from '@/shared/ui/expand-board/tile-pick';

import type { RankRow } from '../utils/present-ranking';
import './rank.css';

/** 줄 수는 자리 높이가 고른다(`rank.css`). 줄을 넉넉히 넘기면 아래부터 가려지고 `pinned` 줄은 남는다. */
export function RankLines({ children }: { readonly children: ReactNode }) {
  return <ul data-slot='rank-lines'>{children}</ul>;
}

export function RankBar({
  row: { firmId, rank, name, count, share, mine, pinned },
  onPick
}: {
  readonly row: RankRow;
  readonly onPick: (firmId: string) => void;
}) {
  return (
    <li
      data-pinned={pinned || undefined}
      data-tile-tone={mine ? 'sky' : undefined}
      className='text-tile-ink'
    >
      <span
        className={cn(
          'relative isolate flex h-full items-center justify-between gap-2 overflow-hidden rounded-nav px-2.5 text-label font-bold tabular-nums',
          mine ? 'bg-tile-ground' : 'bg-tile-track'
        )}
      >
        <span
          aria-hidden
          className={cn(
            'absolute inset-y-0 left-0 -z-1 rounded-nav',
            mine ? 'bg-tile-track' : 'bg-tile-mark'
          )}
          style={{ width: `${share * 100}%` }}
        />
        <span className='truncate'>
          {rank}위 {name}
          {mine ? <span className='sr-only'> 내 사업장</span> : null}
        </span>
        <span>
          {groupDigits(count)}
          <span className='sr-only'>건</span>
        </span>
        {firmId === null ? null : <TilePick onPick={() => onPick(firmId)} />}
      </span>
    </li>
  );
}
