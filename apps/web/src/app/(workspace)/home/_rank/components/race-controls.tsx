/** @module 책임: 누적 그림의 달을 고르는 단추 줄과 처음부터 넘겨 보는 재생 단추를 그린다. */
import { cn } from '@/shared/lib/cn';
import { Button } from '@/shared/ui/button';
import { Icons } from '@/shared/ui/icons';

import { monthNumber, monthTitle } from '@/app/(workspace)/home/_utils/kst-text';
import type { Race } from '../hooks/use-race';

export function RaceControls({
  months,
  race
}: {
  readonly months: readonly string[];
  readonly race: Race;
}) {
  return (
    <div className='grid shrink-0 gap-2.5'>
      <div
        role='group'
        aria-label='어느 달까지 볼지'
        className='grid gap-1'
        style={{ gridTemplateColumns: `repeat(${months.length}, minmax(0, 1fr))` }}
      >
        {months.map((month, index) => (
          <Button
            key={month}
            variant='ghost'
            interaction='quiet'
            aria-label={monthTitle(month)}
            aria-pressed={index === race.at}
            className={cn(
              'h-11 min-w-0 rounded-cta px-0 text-table font-bold tracking-tight',
              index === race.at
                ? 'bg-tile-ink text-tile-ground hover:bg-tile-ink hover:text-tile-ground'
                : 'bg-tile-track text-tile-ink hover:bg-tile-mark hover:text-tile-ink',
              index < race.at && 'bg-tile-mark'
            )}
            onClick={() => race.show(index)}
          >
            <span>
              {monthNumber(month)}
              <span className='@max-sm/tile-side:hidden'>월</span>
            </span>
          </Button>
        ))}
      </div>
      <Button
        variant='ghost'
        className='h-11 justify-self-start rounded-full bg-tile-ink px-4.5 text-control font-bold text-tile-ground hover:bg-tile-ink/90 hover:text-tile-ground'
        onClick={race.toggle}
      >
        {race.playing ? (
          <Icons.pause aria-hidden className='fill-current' />
        ) : (
          <Icons.play aria-hidden className='fill-current' />
        )}
        {race.playing ? '멈추기' : '처음부터 보기'}
      </Button>
    </div>
  );
}
