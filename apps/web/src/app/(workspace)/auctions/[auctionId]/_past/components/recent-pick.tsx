/** @module 책임: 지난 낙찰의 품목 창 아래에서 공고를 몇 건까지 그릴지 고른다. */
'use client';

import { formatCount } from '@/shared/lib/number-format';
import { RadioGroup, RadioGroupChip } from '@/shared/ui/radio-group';

export function RecentPick({
  recent,
  few,
  total,
  onRecent
}: {
  readonly recent: boolean;
  /** 몇 건만 그리는 쪽의 이름이다(`최근 12건`, `이 공고 앞뒤 12건`). */
  readonly few: string;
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
          {few}
        </RadioGroupChip>
        <RadioGroupChip value={false} className='h-9 px-3 text-label'>
          전체 {formatCount(total)}
        </RadioGroupChip>
      </RadioGroup>
    </>
  );
}
