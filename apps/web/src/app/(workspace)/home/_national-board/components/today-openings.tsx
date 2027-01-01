/** @module 책임: 사업장이 없는 계정의 첫 칸 아래에 오늘 전국 개찰 수와 새 공고, 결과의 수를 보인다. 전국 현황판과 같은 읽기라 두 칸의 수가 늘 같다. */
'use client';

import { ReadCount } from '@/app/(workspace)/home/_components/read-count';
import { useUnread } from '@/app/(workspace)/home/_hooks/use-unread';
import { isUnread } from '@/app/(workspace)/home/_utils/intake-mark';
import { formatCount, groupDigits } from '@/shared/lib/number-format';
import { FlowText } from '@/shared/ui/flow-number';
import { regionsBuilt, useRegions } from '../hooks/use-regions';
import { NEWS_NAME } from '../utils/news';

const LANES = ['notices', 'results'] as const;

export function TodayOpenings() {
  const state = useRegions();
  const regions = state.kind === 'ready' ? state.value : null;
  const { lanes } = useUnread(regions === null ? null : regionsBuilt(regions));
  const count = regions?.totals.openings ?? null;
  const textOf = (lane: (typeof LANES)[number]) => {
    const laneCount = regions?.totals[lane] ?? null;
    return laneCount === null || isUnread(laneCount, lane, lanes) ? '–' : formatCount(laneCount);
  };
  return (
    <div
      data-slot='today-openings'
      className='mt-auto border-t border-tile-line pt-3 font-semibold tabular-nums'
    >
      <p className='text-control'>오늘 전국 개찰</p>
      <div className='flex flex-wrap items-end justify-between gap-x-4 gap-y-1'>
        <p className='text-value leading-tight font-extrabold tracking-tight whitespace-nowrap'>
          <ReadCount followed={count !== null}>
            {count === null ? null : groupDigits(count)}
          </ReadCount>
          {count === null ? null : <small className='text-title font-bold'>건</small>}
        </p>
        <dl className='flex gap-x-4 pb-1 text-label'>
          {LANES.map((lane) => (
            <div key={lane} className='flex gap-1 whitespace-nowrap'>
              <dt className='text-tile-sub'>{NEWS_NAME[lane]}</dt>
              <dd className='font-bold'>
                <FlowText>{textOf(lane)}</FlowText>
              </dd>
            </div>
          ))}
        </dl>
      </div>
    </div>
  );
}
