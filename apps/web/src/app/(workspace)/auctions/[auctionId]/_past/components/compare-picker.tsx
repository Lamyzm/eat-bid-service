/** @module 책임: 나란히 놓고 볼 공고를 다섯 건까지 고르는 창을 연다. 품목이 달라도 고를 수 있고 해마다 묶는다. */
'use client';

import { formatCount, formatValuePercent } from '@/shared/lib/number-format';
import { Button } from '@/shared/ui/button';
import { Popover, PopoverContent, PopoverTitle, PopoverTrigger } from '@/shared/ui/popover';

import { PickRow } from '@/app/(workspace)/auctions/[auctionId]/_components/pick-row';
import { itemText } from '@/app/(workspace)/auctions/[auctionId]/_utils/notice';
import type { Round } from '@/app/(workspace)/auctions/[auctionId]/_utils/round';
import { COMPARE_MAX, toggleCompared } from '../utils/past-view';
import { PICK_TRIGGER } from '@/app/(workspace)/auctions/[auctionId]/_utils/pick-trigger';
import { yearOf } from '@/app/(workspace)/auctions/[auctionId]/_utils/round';

export function ComparePicker({
  all,
  compared,
  onPick
}: {
  readonly all: readonly Round[];
  readonly compared: readonly string[];
  /** null이면 처음 고른 공고로 돌아간다. */
  readonly onPick: (compared: readonly string[] | null) => void;
}) {
  const newest = all.toReversed();
  return (
    <Popover>
      <PopoverTrigger appearance='bare' className={PICK_TRIGGER}>
        공고 {formatCount(compared.length)}
      </PopoverTrigger>
      <PopoverContent variant='kit' align='center' className='flex w-85 flex-col p-0'>
        <div className='flex items-center justify-between gap-2 py-1.5 pr-2 pl-5'>
          <PopoverTitle className='text-label font-bold text-ink-1'>
            비교할 공고{' '}
            <small className='text-table font-medium text-ink-3 tabular-nums'>
              {compared.length}/{COMPARE_MAX}건
            </small>
          </PopoverTitle>
          <Button variant='ghost' size='md' onClick={() => onPick(null)}>
            초기화
          </Button>
        </div>
        <div className='min-h-0 flex-1 overflow-y-auto overscroll-contain px-3 pb-3'>
          {newest.map((round, index) => {
            const { auctionId } = round;
            const before = newest[index - 1];
            const checked = compared.includes(auctionId);
            return (
              <div key={auctionId}>
                {before !== undefined && yearOf(before) === yearOf(round) ? null : (
                  <p className='px-2 pt-2 pb-1 text-table font-semibold text-ink-3'>
                    {yearOf(round)}년
                  </p>
                )}
                <PickRow
                  checked={checked}
                  disabled={checked ? compared.length === 1 : compared.length >= COMPARE_MAX}
                  count={round.win === null ? '' : formatValuePercent(round.win.rate.text)}
                  onToggle={() => onPick(toggleCompared(compared, auctionId))}
                >
                  {round.monthDay}{' '}
                  <span className='font-medium text-ink-3'>{itemText(round.items)}</span>
                </PickRow>
              </div>
            );
          })}
        </div>
      </PopoverContent>
    </Popover>
  );
}
