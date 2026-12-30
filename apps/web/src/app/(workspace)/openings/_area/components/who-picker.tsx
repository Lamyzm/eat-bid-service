/** @module 책임: 모든 공고와 내가 넣은 공고 가운데 볼 것을 고른다. 사업장이 없는 계정에는 같은 자리에 사업장을 등록하러 가는 단추를 둔다. */
'use client';

import { stateActionLabel } from '@/shared/lib/state-action';
import Link from 'next/link';

import { cn } from '@/shared/lib/cn';
import { groupDigits } from '@/shared/lib/number-format';
import { buttonVariants } from '@/shared/ui/button';
import { Segments } from '@/shared/ui/segments';

import { DARK_BUTTON } from '@/app/(workspace)/openings/_components/dark-button';
import type { DayWho } from '@/app/(workspace)/openings/_utils/day-view';

const WIDTH = 'w-53.5 max-md:w-full max-md:max-w-53.5';

export function WhoPicker({
  who,
  mineCount,
  registered,
  onWho
}: {
  readonly who: DayWho;
  readonly mineCount: number;
  /** 등록한 사업장이 있다. */
  readonly registered: boolean;
  readonly onWho: (who: DayWho) => void;
}) {
  if (!registered)
    return (
      <Link
        href='/account'
        className={cn(buttonVariants({ size: 'sm' }), DARK_BUTTON, 'h-11', WIDTH)}
      >
        {stateActionLabel('block.no-business', 'register')}
      </Link>
    );
  return (
    <Segments
      label='볼 공고'
      size='lg'
      options={[
        { value: 'all', label: '모든 공고' },
        {
          value: 'mine',
          label: '내 공고',
          count: groupDigits(mineCount),
          disabled: mineCount === 0 && who === 'all'
        }
      ]}
      value={who}
      onPick={onWho}
      className={cn(WIDTH, '*:flex-1')}
    />
  );
}
