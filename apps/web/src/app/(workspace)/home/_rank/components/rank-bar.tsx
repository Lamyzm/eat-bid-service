/** @module 책임: 기본 칸의 순위 줄 — 자리에 들어가는 만큼만 보이는 목록, 막대 위에 얹힌 순위·이름과 건수, 순위가 없을 때의 옅은 줄 — 을 그린다. */
import type { ReactNode } from 'react';

import { cn } from '@/shared/lib/cn';
import { groupDigits } from '@/shared/lib/number-format';
import { FlowText } from '@/shared/ui/flow-number';
import { RowFill } from '@/shared/ui/grow-bar';

import type { RankRow } from '../utils/present-ranking';
import './rank.css';

const GHOST = [0.9, 0.8, 0.75, 0.65, 0.6, 0.5, 0.45, 0.4] as const;

/** 줄 수는 자리 높이가 고른다(`rank.css`). 줄을 넉넉히 넘기면 아래부터 가려지고 `pinned` 줄은 남는다. */
export function RankLines({ children }: { readonly children: ReactNode }) {
  return <ul data-slot='rank-lines'>{children}</ul>;
}

export function RankBar({
  row: { rank, name, count, share, mine, pinned }
}: {
  readonly row: RankRow;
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
        <RowFill
          share={share}
          className={cn('-z-1 rounded-nav', mine ? 'bg-tile-track' : 'bg-tile-mark')}
        />
        <span className='truncate'>
          {rank}위 {name}
          {mine ? <span className='sr-only'> 내 사업장</span> : null}
        </span>
        <span>
          <FlowText>{groupDigits(count)}</FlowText>
          <span className='sr-only'>건</span>
        </span>
      </span>
    </li>
  );
}

export function GhostRankBars() {
  return (
    <RankLines>
      {GHOST.map((share) => (
        <li key={share} aria-hidden>
          <span
            className='block h-full rounded-nav bg-tile-track'
            style={{ width: `${share * 100}%` }}
          />
        </li>
      ))}
    </RankLines>
  );
}
