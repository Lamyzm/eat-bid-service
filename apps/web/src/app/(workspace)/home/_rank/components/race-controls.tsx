/** @module 책임: 누적 그림의 달을 고르는 단추 줄, 처음부터 넘겨 보는 재생 단추와 선 색의 범례를 그린다. */
'use client';

import type { CSSProperties } from 'react';

import { cn } from '@/shared/lib/cn';
import { Button } from '@/shared/ui/button';
import { LegendMark, TileLegend } from '@/shared/ui/expand-board/tile-face';
import { Icons } from '@/shared/ui/icons';
import { PickedMark, useMarkTrail } from '@/shared/ui/picked-mark';

import { monthNumber, monthTitle } from '@/app/(workspace)/home/_utils/kst-text';
import type { Race } from '../hooks/use-race';

export function RaceControls({
  months,
  race,
  hasMine
}: {
  readonly months: readonly string[];
  readonly race: Race;
  /** 그림에 내 사업장의 선이 있는가다. */
  readonly hasMine: boolean;
}) {
  const mark = useMarkTrail();
  return (
    <div className='grid shrink-0 gap-2.5'>
      <div
        role='group'
        aria-label='어느 달까지 볼지'
        // 휴대폰에서는 열두 달을 두 줄로 나눠 단추 하나의 폭이 44px을 넘는다.
        className='grid grid-cols-[repeat(var(--months),minmax(0,1fr))] gap-1 max-sm:grid-cols-6'
        style={{ '--months': months.length } as CSSProperties}
      >
        {months.map((month, index) => (
          <Button
            key={month}
            variant='ghost'
            interaction='quiet'
            aria-label={monthTitle(month)}
            aria-pressed={index === race.at}
            className={cn(
              // 단추 사이의 틈도 눌린다. 틈의 절반(2px)에 단추의 투명 테두리 1px을 더한 만큼 넓힌다.
              'relative isolate h-11 min-w-0 rounded-cta px-0 text-table font-bold tracking-tight after:absolute after:-inset-x-0.75 after:inset-y-0 max-sm:after:-inset-y-0.75',
              index === race.at
                ? 'z-1 bg-tile-mark text-tile-ground hover:bg-tile-mark hover:text-tile-ground'
                : 'bg-tile-track text-tile-ink hover:bg-tile-mark hover:text-tile-ink',
              index < race.at && 'bg-tile-mark'
            )}
            onClick={() => race.show(index)}
          >
            {index === race.at ? (
              <PickedMark trail={mark} className='-z-1 rounded-cta bg-tile-ink' />
            ) : null}
            <span>
              {monthNumber(month)}
              <span className='sm:@max-sm/tile-side:hidden'>월</span>
            </span>
          </Button>
        ))}
      </div>
      <div className='flex items-center justify-between gap-3'>
        <Button
          variant='ghost'
          className='h-11 rounded-full bg-tile-ink px-4.5 text-control font-bold text-tile-ground hover:bg-tile-ink/90 hover:text-tile-ground'
          onClick={race.toggle}
        >
          {race.playing ? (
            <Icons.pause aria-hidden className='fill-current' />
          ) : (
            <Icons.play aria-hidden className='fill-current' />
          )}
          {race.playing ? '멈추기' : '처음부터 보기'}
        </Button>
        {hasMine ? (
          <TileLegend>
            <LegendMark className='bg-brand-strong'>내 사업장</LegendMark>
          </TileLegend>
        ) : null}
      </div>
    </div>
  );
}
