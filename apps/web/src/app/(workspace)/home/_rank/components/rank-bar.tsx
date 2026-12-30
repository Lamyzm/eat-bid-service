/** @module 책임: 기본 칸의 순위 줄 — 자리에 들어가는 만큼만 보이는 목록, 막대 위에 얹힌 순위·이름과 건수, 순위가 없을 때의 옅은 줄 — 을 그린다. */
import { cn } from '@/shared/lib/cn';
import { groupDigits } from '@/shared/lib/number-format';
import { TilePick } from '@/shared/ui/expand-board/tile-pick';
import { FlowText } from '@/shared/ui/flow-number';
import { RowFill } from '@/shared/ui/grow-bar';
import { MovingRows } from '@/shared/ui/moving-rows';

import type { RankRow } from '../utils/present-ranking';
import './rank.css';

const GHOST = [0.9, 0.8, 0.75, 0.65, 0.6, 0.5, 0.45, 0.4] as const;

/** 줄 수는 자리 높이가 고른다(`rank.css`). 줄을 넉넉히 넘기면 아래부터 가려지고 `pinned` 줄은 남는다. 보는 동안 순위가 바뀌면 줄이 자리를 바꾼다. */
export function RankLines({
  rows,
  onPick
}: {
  readonly rows: readonly RankRow[];
  /** 펼칠 것이 없는 칸은 주지 않는다. */
  readonly onPick?: (firmId: string) => void;
}) {
  return (
    <MovingRows slot='rank-lines'>
      {rows.map((row) => (
        <RankBar key={row.key} row={row} onPick={onPick} />
      ))}
    </MovingRows>
  );
}

function RankBar({
  row: { firmId, rank, name, count, share, mine, pinned },
  onPick
}: {
  readonly row: RankRow;
  readonly onPick: ((firmId: string) => void) | undefined;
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
        {onPick === undefined || firmId === null ? null : (
          <TilePick onPick={() => onPick(firmId)} />
        )}
      </span>
    </li>
  );
}

export function GhostRankBars() {
  return (
    <ul data-slot='rank-lines'>
      {GHOST.map((share) => (
        <li key={share} aria-hidden>
          <span
            className='block h-full rounded-nav bg-tile-track'
            style={{ width: `${share * 100}%` }}
          />
        </li>
      ))}
    </ul>
  );
}
