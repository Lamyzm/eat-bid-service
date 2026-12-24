/** @module 책임: 지난 낙찰의 품목 창 아래에서 최근 몇 건까지 그릴지 고른다. */
'use client';

import { formatCount } from '@/shared/lib/number-format';
import { RadioGroup, RadioGroupChip } from '@/shared/ui/radio-group';

import { RECENT_COUNT } from '../utils/past-view';

export function RecentPick({
  recent,
  total,
  onRecent
}: {
  readonly recent: boolean;
  readonly total: number;
  readonly onRecent: (recent: boolean) => void;
}) {
  return (
    <>
      <h4 className='px-2 pt-3 pb-1.5 text-label font-bold text-ink-1'>몇 건까지</h4>
      <RadioGroup
        aria-label='몇 건까지'
        value={recent}
        onValueChange={(next) => onRecent(next === true)}
        className='flex w-auto gap-1.5 pl-2'
      >
        <RadioGroupChip value={true} className='h-9 px-3 text-label'>
          최근 {RECENT_COUNT}건
        </RadioGroupChip>
        <RadioGroupChip value={false} className='h-9 px-3 text-label'>
          전체 {formatCount(total)}
        </RadioGroupChip>
      </RadioGroup>
    </>
  );
}
