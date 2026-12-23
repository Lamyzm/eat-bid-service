/** @module 책임: `오늘 올라온 공고`의 펼친 모습 — 품목 고르기와 그 품목의 공고 목록 — 을 그리고, 고른 품목을 소유한다. */
'use client';

import { useState } from 'react';

import { cn } from '@/shared/lib/cn';
import { formatWon } from '@/shared/lib/number-format';
import { Button } from '@/shared/ui/button';
import { TileFull, TileSheet, TileSide } from '@/shared/ui/expand-board/tile-full';

import { SheetRow } from '@/app/(workspace)/preview/parts/expand-board/_components/sheet-row';
import { ITEM_COUNTS, MOST_ITEM_COUNT, NEW_NOTICES } from '../utils/new-notices';

export default function NoticesFull() {
  const [item, setItem] = useState<string | null>(null);
  const notices = NEW_NOTICES.filter((notice) => item === null || notice.item === item);
  return (
    <TileFull>
      <TileSide description='품목을 누르면 그 품목 공고가 나와요'>
        <div role='group' aria-label='품목 고르기' className='flex min-h-0 flex-1 flex-col gap-1.5'>
          {ITEM_COUNTS.map(({ item: name, count }) => (
            <ItemButton
              key={name}
              name={name}
              count={count}
              picked={item === name}
              onPick={() => setItem(item === name ? null : name)}
            />
          ))}
        </div>
      </TileSide>
      <TileSheet title={`${item ?? '최근'} 공고`}>
        <ul>
          {notices.map((notice) => (
            <SheetRow
              key={notice.key}
              name={notice.school}
              value={formatWon(notice.base)}
              detail={
                <>
                  <span>{notice.region}</span>
                  <span>{notice.item}</span>
                  <span>{notice.opens}</span>
                </>
              }
            />
          ))}
        </ul>
      </TileSheet>
    </TileFull>
  );
}

function ItemButton({
  name,
  count,
  picked,
  onPick
}: {
  readonly name: string;
  readonly count: number;
  readonly picked: boolean;
  readonly onPick: () => void;
}) {
  return (
    <Button
      variant='ghost'
      aria-pressed={picked}
      onClick={onPick}
      className={cn(
        'relative isolate flex h-auto max-h-14 min-h-0 w-full flex-1 justify-between overflow-hidden rounded-nav bg-tile-line/60 px-3 text-control text-ink-1 tabular-nums',
        picked && 'outline-2 -outline-offset-2 outline-ink-1 outline-solid'
      )}
    >
      <span
        aria-hidden
        className='absolute inset-y-0 left-0 -z-1 rounded-nav bg-tile-track/70'
        style={{ width: `${(count / MOST_ITEM_COUNT) * 100}%` }}
      />
      <span className='font-semibold'>{name}</span>
      <span className='font-bold'>{count}</span>
    </Button>
  );
}
