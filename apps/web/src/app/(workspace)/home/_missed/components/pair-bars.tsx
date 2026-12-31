/**
 * @module 책임: 펼친 칸의 달마다 쌍 막대다. 달을 짚으면 위의 두 숫자가 그달 것으로 바뀌고, 누르면 그달을 고른다. 고른 달은 오른쪽 목록도 따른다.
 */
import type { MonthPair } from '@/entities/value-method/utils/month-pairs';
import { ToggleGroup, ToggleGroupItem } from '@/shared/ui/toggle-group';

import { pairDigits, pairText, pointByMouse } from '../utils/present-missed';
import { MonthBars, MonthLabel, YearChart } from './year-chart';

export function PairBars({
  pairs,
  picked,
  pointed,
  onPoint,
  onPick
}: {
  readonly pairs: readonly MonthPair[];
  /** 고른 달(`2026-10`)이다. 고르지 않았으면 null이다. */
  readonly picked: string | null;
  readonly pointed: string | null;
  readonly onPoint: (month: string | null) => void;
  readonly onPick: (month: string | null) => void;
}) {
  return (
    <YearChart>
      <ToggleGroup
        aria-label='달마다 낙찰 건수'
        data-slot='year-pairs'
        data-digits={pairDigits(pairs)}
        className='w-full items-stretch gap-0'
        value={picked === null ? [] : [picked]}
        onValueChange={([next]) => onPick(next ?? null)}
        onPointerLeave={() => onPoint(null)}
      >
        {pairs.map((pair) => (
          <ToggleGroupItem
            key={pair.month}
            value={pair.month}
            disabled={pair.counted === null}
            data-slot='year-month'
            data-pointed={pair.month === pointed || undefined}
            aria-label={pairText(pair)}
            onPointerMove={pointByMouse(pair.counted === null ? null : pair.month, onPoint)}
            // 공용 단추의 가로 배치와 여백을 지운다. 달 하나의 배치는 `year-pairs.css`가 정한다.
            className='h-auto min-w-0 shrink cursor-pointer items-stretch gap-0 px-0 text-table text-tile-ink hover:bg-transparent aria-pressed:bg-(--eb-tile-teal-month) data-pointed:bg-(--eb-tile-teal-month) hover:text-tile-ink focus-visible:border-transparent focus-visible:ring-2 focus-visible:ring-brand disabled:pointer-events-auto disabled:cursor-default disabled:opacity-100'
          >
            {pair.counted === null ? (
              <span aria-hidden className='flex-1' />
            ) : (
              <MonthBars counted={pair.counted} />
            )}
            <MonthLabel month={pair.month} />
          </ToggleGroupItem>
        ))}
      </ToggleGroup>
    </YearChart>
  );
}
