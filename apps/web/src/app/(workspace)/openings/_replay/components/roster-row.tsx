/** @module 책임: 명단의 한 행을 그린다. 업체 행은 누르면 그림에서 그 점을 가리키고, 하한 구분선과 eatbid 추천은 업체 사이의 제자리에 선다. */
import { memo, type ReactNode } from 'react';

import { cn } from '@/shared/lib/cn';
import { Button } from '@/shared/ui/button';

import type { ReplayBid } from '../utils/replay-model';
import type { RosterLine } from '../utils/roster-list';

/** 순위, 업체 이름, 기초금액 대비 %다. */
const COLUMNS =
  'grid h-7.75 w-full grid-cols-[1.75rem_minmax(0,1fr)_auto] items-center gap-1.5 px-2.5 text-left text-control';

/** 업체가 아닌 행이다. 순위가 없으므로 왼쪽 끝에서 시작한다. */
const MARKER = 'flex h-7.75 items-center gap-2.25 px-2.5';

export const RosterRow = memo(function RosterRow({
  line,
  stacked = false,
  ranked,
  faded,
  picked,
  onPick
}: {
  readonly line: RosterLine;
  /** 세는 동안의 행이다. 넣은 차례대로 위로 쌓이고, 목록이 통째로 내려온다(`CountingList`). */
  readonly stacked?: boolean;
  /** 낙찰이 나온 뒤의 명단이다. 그 전에는 누가 낙찰인지 드러내지 않는다. */
  readonly ranked: boolean;
  readonly faded: boolean;
  readonly picked: boolean;
  readonly onPick: (bidId: string) => void;
}) {
  switch (line.kind) {
    case 'floor':
      return <Divider isFloor>{line.text}</Divider>;
    case 'withdrawn':
      return <Divider>{line.text}</Divider>;
    case 'recommended':
      return (
        <li className={cn(MARKER, 'justify-between text-control font-bold text-replay-k2-ink')}>
          <span className='truncate'>
            eatbid 추천
            {line.wins ? <Tag>이 값이면 낙찰</Tag> : null}
          </span>
          <span className='tabular-nums'>{line.rate}</span>
        </li>
      );
    case 'bid':
      return (
        <li
          className={stacked ? 'absolute inset-x-0 top-0' : undefined}
          style={stacked ? { translate: `0 ${-100 * (line.bid.turn + 1)}%` } : undefined}
        >
          <Button
            variant='ghost'
            interaction='quiet'
            aria-pressed={picked}
            className={cn(
              COLUMNS,
              'rounded-cta font-medium text-replay-ink hover:bg-replay-ink/7 hover:text-current focus-visible:ring-0 focus-visible:outline-2 focus-visible:-outline-offset-3 focus-visible:outline-replay-ink aria-pressed:bg-replay-ink/15',
              toneOf(line.bid, { ranked, faded })
            )}
            // 재생하는 동안 행이 밀려 내려간다. 떼는 자리가 아니라 누른 자리의 업체를 고른다.
            onPointerDown={(event) => {
              if (event.button === 0) onPick(line.bid.id);
            }}
            onClick={(event) => {
              if (event.detail === 0) onPick(line.bid.id);
            }}
          >
            <Place text={line.place} unit={ranked ? '위' : '번째'} />
            <span className='flex min-w-0 items-baseline'>
              <span
                className={cn('truncate', ranked && line.bid.mine && 'text-replay-mine-ink')}
                title={line.bid.firm}
              >
                {line.bid.firm}
              </span>
              {ranked && line.bid.awarded ? <Tag>낙찰</Tag> : null}
              {ranked && line.bid.awarded && line.bid.withdrawn ? <Tag>철회</Tag> : null}
            </span>
            <span className='tabular-nums'>{line.bid.rate.text}</span>
          </Button>
        </li>
      );
  }
});

function toneOf(
  { mine, awarded, belowFloor }: ReplayBid,
  { ranked, faded }: { readonly ranked: boolean; readonly faded: boolean }
): string {
  if (ranked && awarded) return 'font-bold text-replay-won-ink';
  if (mine) return 'font-bold text-replay-mine-ink';
  return faded && belowFloor ? 'text-replay-below-ink' : '';
}

function Place({ text, unit }: { readonly text: string; readonly unit: string }) {
  return (
    <span className='text-label text-replay-soft tabular-nums'>
      {text}
      {text === '' ? null : <span className='sr-only'>{unit}</span>}
    </span>
  );
}

const Tag = ({ children }: { readonly children: ReactNode }) => (
  <span className='ml-1.75 shrink-0 text-table font-semibold'>{children}</span>
);

/** 이름 뒤로 선이 이어지는 구분선이다. */
function Divider({
  isFloor = false,
  children
}: {
  readonly isFloor?: boolean;
  readonly children: ReactNode;
}) {
  return (
    <li
      data-floor={isFloor || undefined}
      className={cn(
        MARKER,
        'text-label font-bold tabular-nums after:flex-1 after:rounded-full after:bg-current',
        isFloor ? 'after:h-0.5' : 'text-replay-soft after:h-px after:opacity-50'
      )}
    >
      {children}
    </li>
  );
}
