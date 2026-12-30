/** @module 책임: 값 표의 오른쪽 줄 끝 요약 — 가운데 값, 낙찰 건수 — 을 줄마다 하나씩 적는다. */
import { memo } from 'react';

import { formatCount } from '@/shared/lib/number-format';
import type { Round } from '@/app/(workspace)/auctions/[auctionId]/_utils/round';
import { sumOf } from '../utils/past-cells';
import type { PastLine } from '../utils/past-lines';
import { seriesTitle } from '../utils/past-series';

export const PastSums = memo(function PastSums({
  lines,
  rounds,
  offset,
  uncounted
}: {
  readonly lines: readonly PastLine[];
  readonly rounds: readonly Round[];
  readonly offset: boolean;
  readonly uncounted: boolean;
}) {
  return (
    <ul
      aria-label='보이는 공고 요약'
      className='pt-(--past-head) text-table text-ink-3 tabular-nums'
    >
      {lines.map((line) => {
        const whole = sumOf(line, rounds, offset);
        const sum = uncounted && whole?.of != null ? null : whole;
        return (
          <li
            key={line.key}
            className='flex h-(--past-row) items-center gap-0.75 pl-2 whitespace-nowrap'
          >
            {sum === null ? null : (
              <>
                <span className='sr-only'>{seriesTitle(line)}</span>
                {sum.label} <b className='text-ink-1'>{sum.value}</b>
                {sum.of === null ? null : <span>/ {formatCount(sum.of)}</span>}
              </>
            )}
          </li>
        );
      })}
    </ul>
  );
});
