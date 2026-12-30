/** @module 책임: 볼 공고지역 시도를 고른다: `전국`, 내 시도, 그 밖의 시도 목록. 단추마다 그날 그 지역의 공고 수가 있고, 공고가 없는 지역은 누를 수 없다. */
'use client';

import { useState } from 'react';

import { cn } from '@/shared/lib/cn';
import { groupDigits } from '@/shared/lib/number-format';
import { Button } from '@/shared/ui/button';
import { Popover, PopoverContent, PopoverTrigger } from '@/shared/ui/popover';
import { Segments } from '@/shared/ui/segments';

import type { AreaCount } from '@/app/(workspace)/openings/_utils/day-choice';

const WHOLE = 'all';

export function AreaPicker({
  sido,
  homeSido,
  total,
  areas,
  onArea
}: {
  /** null은 전국이다. */
  readonly sido: string | null;
  readonly homeSido: string | null;
  readonly total: number;
  readonly areas: readonly AreaCount[];
  readonly onArea: (area: string) => void;
}) {
  const home = areas.find(({ id }) => id === homeSido);
  const picked = sido ?? WHOLE;
  const other = areas.find(({ id }) => id === sido && id !== homeSido);
  const near = [{ value: WHOLE, label: '전국', count: groupDigits(total) }].concat(
    home === undefined ? [] : [{ value: home.id, label: home.name, count: groupDigits(home.count) }]
  );
  return (
    <div className='flex w-fit max-w-full rounded-control bg-press p-1'>
      <Segments
        label='지역'
        size='lg'
        options={near.map((option) => ({
          ...option,
          disabled: option.value === home?.id && home.count === 0 && sido !== home.id
        }))}
        value={other === undefined ? picked : null}
        onPick={onArea}
        className='min-w-0 bg-transparent p-0 sm:*:min-w-24'
      />
      <OtherAreas
        picked={other ?? null}
        areas={areas.filter(({ id }) => id !== homeSido)}
        onArea={onArea}
      />
    </div>
  );
}

function OtherAreas({
  picked,
  areas,
  onArea
}: {
  readonly picked: AreaCount | null;
  readonly areas: readonly AreaCount[];
  readonly onArea: (area: string) => void;
}) {
  const [open, setOpen] = useState(false);
  return (
    <Popover modal open={open} onOpenChange={setOpen}>
      <PopoverTrigger
        appearance='bare'
        render={<Button variant='ghost' interaction='quiet' />}
        className={cn(
          'ml-1 h-9 min-w-0 gap-1.5 rounded-nav px-3.25 text-control font-bold text-ink-2 hover:bg-transparent hover:text-ink-1 max-sm:px-2.5 sm:min-w-31',
          picked !== null &&
            'bg-panel text-ink-1 shadow-panel hover:bg-panel aria-expanded:bg-panel'
        )}
      >
        {picked === null ? (
          '다른 지역'
        ) : (
          <>
            <span className='sr-only'>다른 지역, </span>
            {picked.name} <span className='tabular-nums'>{groupDigits(picked.count)}</span>
          </>
        )}
      </PopoverTrigger>
      <PopoverContent
        variant='kit'
        align='end'
        aria-label='다른 지역 고르기'
        className='max-h-(--available-height) w-72.5'
      >
        <ul className='grid grid-cols-2 gap-0.5'>
          {areas.map(({ id, name, count }) => (
            <li key={id}>
              <Button
                variant='ghost'
                interaction='quiet'
                aria-pressed={id === picked?.id}
                disabled={count === 0}
                onClick={() => {
                  setOpen(false);
                  onArea(id);
                }}
                className='h-10 w-full justify-between rounded-row px-3 text-control font-semibold text-ink-1 aria-pressed:bg-press'
              >
                {name}
                <span className='text-ink-2 tabular-nums'>{groupDigits(count)}</span>
              </Button>
            </li>
          ))}
        </ul>
      </PopoverContent>
    </Popover>
  );
}
