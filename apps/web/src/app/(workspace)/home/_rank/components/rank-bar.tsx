/** @module 책임: 기본 칸의 순위 한 줄 — 막대 위에 얹힌 순위·이름과 건수 — 과 아직 순위가 없을 때의 옅은 줄을 그린다. */
import { cn } from '@/shared/lib/cn';
import { groupDigits } from '@/shared/lib/number-format';

import type { RankRow } from '../utils/present-ranking';

const LINE = 'flex h-[clamp(1.5rem,14cqh,2.75rem)] rounded-nav';
const GHOST = [0.9, 0.8, 0.75, 0.65, 0.6] as const;

export function RankBar({ row: { rank, name, count, share, mine } }: { readonly row: RankRow }) {
  return (
    <li data-tile-tone={mine ? 'sky' : undefined} className='pb-1.25 text-tile-ink last:pb-0'>
      <span
        className={cn(
          LINE,
          'relative isolate items-center justify-between gap-2 overflow-hidden px-2.5 text-label font-bold tabular-nums',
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
      </span>
    </li>
  );
}

export function GhostRankBars() {
  return (
    <div aria-hidden className='flex min-h-0 flex-col gap-1.25 overflow-hidden'>
      {GHOST.map((share) => (
        <span
          key={share}
          className={cn(LINE, 'shrink-0 bg-tile-track')}
          style={{ width: `${share * 100}%` }}
        />
      ))}
    </div>
  );
}
