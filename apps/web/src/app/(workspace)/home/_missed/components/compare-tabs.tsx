/** @module 책임: 내 값과 eatbid 값을 견준 세 묶음을 건수와 함께 고르는 단추 줄을 그린다. */
'use client';

import { cn } from '@/shared/lib/cn';
import { groupDigits } from '@/shared/lib/number-format';
import { FlowText } from '@/shared/ui/flow-number';
import { ToggleGroup, ToggleGroupItem } from '@/shared/ui/toggle-group';

import { useCompareGroup } from '../hooks/use-compare-group';
import { usePrepareGroup } from '../hooks/use-compared-auctions';
import { COMPARE_GROUP_KEYS, compareGroups } from '../utils/compare-groups';
import type { ReplayFigures, ReplayWins } from '../utils/present-missed';

export function CompareTabs({
  wins,
  month,
  figures
}: {
  readonly wins: ReplayWins;
  /** 고른 달과 그달의 숫자다. 고르지 않았으면 null과 1년의 숫자다. */
  readonly month: string | null;
  readonly figures: ReplayFigures;
}) {
  const { group, pickGroup } = useCompareGroup();
  const prepare = usePrepareGroup(wins, month);
  return (
    <ToggleGroup
      aria-label='내 값과 eatbid 값 비교'
      data-slot='compare-tabs'
      spacing={1}
      className='w-full flex-none flex-wrap'
      value={[group]}
      onValueChange={([next]) => {
        // 고른 단추를 다시 누르면 빈 값이 온다. 늘 하나는 골라져 있다.
        const key = COMPARE_GROUP_KEYS.find((candidate) => candidate === next);
        if (key !== undefined) pickGroup(key);
      }}
    >
      {compareGroups(figures).map(({ key, name, count }) => (
        <ToggleGroupItem
          key={key}
          value={key}
          onPointerEnter={() => prepare(key)}
          onFocus={() => prepare(key)}
          className={cn(
            'h-9 cursor-pointer gap-1 rounded-nav px-3 text-control font-semibold whitespace-nowrap max-sm:h-12 max-sm:flex-auto max-sm:flex-col max-sm:gap-0 max-sm:px-1.5 max-sm:text-table text-ink-2 tabular-nums hover:bg-press hover:text-ink-2 focus-visible:border-transparent focus-visible:ring-2 focus-visible:ring-brand aria-pressed:bg-(--eb-tile-teal-picked) aria-pressed:text-eatbid aria-pressed:hover:bg-(--eb-tile-teal) aria-pressed:hover:text-(--eb-tile-teal-eatbid) max-lg:h-11',
            key === 'mine-only' &&
              'aria-pressed:bg-caution-weak aria-pressed:text-caution aria-pressed:hover:bg-(--eb-tile-amber) aria-pressed:hover:text-caution'
          )}
        >
          {name}
          <b className='font-extrabold max-sm:text-control'>
            <FlowText>{groupDigits(count)}</FlowText>
          </b>
        </ToggleGroupItem>
      ))}
    </ToggleGroup>
  );
}
