/** @module 책임: 하루 그림을 자판과 낭독기로 쓰는 입력을 그림 위에 겹쳐 둔다. 좌우로 공고를 고르고 엔터로 열며, 고른 공고의 학교와 낙찰값을 읽어 준다. */
'use client';

import { useId, type KeyboardEvent, type MouseEvent } from 'react';

import type { DayItem } from '@/app/(workspace)/openings/_utils/day-view';
import { Button } from '@/shared/ui/button';
import { Slider } from '@/shared/ui/slider';

export function NoticeKeys({
  items,
  picked,
  onPick,
  onOpen
}: {
  /** 왼쪽 줄부터의 공고다. */
  readonly items: readonly DayItem[];
  readonly picked: number;
  readonly onPick: (index: number) => void;
  readonly onOpen: (event: KeyboardEvent | MouseEvent) => void;
}) {
  const helpId = useId();
  const item = items[picked];
  if (item === undefined) return null;
  // 고를 공고가 하나뿐이면 옮길 데가 없다. 여는 단추만 둔다.
  if (items.length === 1)
    return (
      <Button
        variant='ghost'
        className='pointer-events-none absolute inset-x-0 bottom-0 opacity-0'
        onClick={onOpen}
      >
        {spokenOf(item)}
      </Button>
    );
  return (
    <>
      <span id={helpId} className='sr-only'>
        좌우 방향키로 공고를 고르고 엔터 키를 누르면 열려요
      </span>
      <Slider
        aria-label='이날 개찰된 공고'
        aria-describedby={helpId}
        min={1}
        max={items.length}
        largeStep={10}
        value={[picked + 1]}
        getAriaValueText={(_, value) => {
          const at = items[value - 1];
          return at === undefined ? '' : spokenOf(at);
        }}
        onValueChange={(value) => {
          const [next] = [value].flat();
          if (next !== undefined) onPick(next - 1);
        }}
        onKeyDown={(event) => {
          if (event.key !== 'Enter') return;
          // 명단이 미리 와 있으면 초점이 바로 재생 단추로 간다. 같은 엔터가 그 단추까지 누르지 않게 한다.
          event.preventDefault();
          onOpen(event);
        }}
      />
    </>
  );
}

const spokenOf = ({ notice }: DayItem) => `${notice.school}, 낙찰 ${notice.award.rate.text}`;
