/** @module 책임: 낙찰률 구간마다 공고 수를 막대로 그리고 이 공고가 든 구간을 호박으로 칠한다. 막대 높이는 자리 높이의 비율이다. */
import { cn } from '@/shared/lib/cn';

import { AWARD_BINS, MOST_IN_BIN, THIS_AWARD_BIN } from '../utils/award-bins';

export function AwardHistogram() {
  return (
    <div aria-hidden className='flex min-h-0 flex-1 items-end gap-[1.2%]'>
      {AWARD_BINS.map(({ from, count }, index) => (
        <span
          key={from}
          className={cn(
            'min-h-1 flex-1 rounded-t-badge',
            index === THIS_AWARD_BIN ? 'bg-tile-won' : 'bg-tile-mark opacity-55'
          )}
          style={{ height: `${(count / MOST_IN_BIN) * 100}%` }}
        />
      ))}
    </div>
  );
}
