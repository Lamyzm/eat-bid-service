/** @module 책임: 사업장이 없는 계정의 맨 위 띠에 오늘 전국 개찰 수와 새 공고, 결과의 수를 보인다. 전국 현황판과 같은 읽기라 두 칸의 수가 늘 같다. */
'use client';

import { StripCount } from '@/app/(workspace)/home/_components/strip-count';
import { useUnread } from '@/app/(workspace)/home/_hooks/use-unread';
import { isUnread } from '@/app/(workspace)/home/_utils/intake-mark';
import { formatCount } from '@/shared/lib/number-format';
import { regionsBuilt, useRegions } from '../hooks/use-regions';
import { NEWS_NAME } from '../utils/news';

const LANES = ['notices', 'results'] as const;

export function TodayOpenings() {
  const state = useRegions();
  const regions = state.kind === 'ready' ? state.value : null;
  const { lanes } = useUnread(regions === null ? null : regionsBuilt(regions));
  const textOf = (lane: (typeof LANES)[number]) => {
    const count = regions?.totals[lane] ?? null;
    return count === null || isUnread(count, lane, lanes) ? '–' : formatCount(count);
  };
  return (
    <StripCount
      title='오늘 전국 개찰'
      count={regions?.totals.openings ?? null}
      lines={LANES.map((lane) => ({ label: NEWS_NAME[lane], value: textOf(lane) }))}
    />
  );
}
