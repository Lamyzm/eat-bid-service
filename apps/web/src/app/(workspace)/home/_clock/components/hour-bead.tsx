/**
 * @module 책임: 시각 줄의 구슬 하나를 그린다. 짚으면 그 시각의 학교가 뜨고 누르면 열린 채 고정된다. 공고가 하나뿐인 시각은 누르면 바로 그 공고로 간다.
 */
'use client';

import Link from 'next/link';
import type { CSSProperties, ReactNode } from 'react';

import { buildAuctionRoute } from '@/routing/auction';
import { formatCount, groupDigits } from '@/shared/lib/number-format';
import { beadHover } from '@/shared/lib/time-policy';
import { Button } from '@/shared/ui/button';
import { FlowText } from '@/shared/ui/flow-number';
import { HoverCard, HoverCardContent, HoverCardTrigger } from '@/shared/ui/hover-card';
import { Popover, PopoverContent, PopoverTitle, PopoverTrigger } from '@/shared/ui/popover';

import type { HourSlot } from '../utils/day-board';
import { noticeWord } from '../utils/notice-word';
import { slotName } from '../utils/slot-note';
import { HourNotices } from './hour-notices';

/** 보이는 동그라미는 안쪽 글이 그린다. 단추는 누를 자리(`hour-line.css`)만 낸다. */
const BEAD =
  'grid h-(--hour-hit) w-(--hour-hit-wide) place-items-center rounded-full border-0 p-0 outline-none hover:bg-transparent focus-visible:ring-0 aria-expanded:bg-transparent';
const PANEL = 'max-h-[min(30rem,var(--available-height))] w-84 rounded-summary p-2';

/** 목록이 여닫히려 할 때 Base UI가 주는 것 가운데 줄이 쓰는 둘이다. */
export type BeadChange = { readonly reason: string; readonly cancel: () => void };

export function HourBead({
  slot,
  note,
  more,
  isMany,
  isShown,
  onShownChange,
  style
}: {
  readonly slot: HourSlot;
  readonly note: string | null;
  /** 목록 끝에 설, 읽지 않은 나머지 공고로 가는 줄이다. */
  readonly more: ReactNode;
  readonly isMany: boolean;
  /** 이 시각의 목록이 떠 있는지다. 한 번에 한 시각만 뜨게 줄이 정한다. */
  readonly isShown: boolean;
  readonly onShownChange: (isOpening: boolean, details: BeadChange) => void;
  readonly style: CSSProperties;
}) {
  const [only, another] = slot.notices;
  const bead = {
    'data-slot': 'hour-bead',
    'data-state': slot.state,
    className: BEAD,
    style
  } as const;
  const name = `${slot.hour}시 ${formatCount(slot.count)}`;
  const count = (
    <span data-slot='hour-bead-count'>
      <FlowText>{groupDigits(slot.count)}</FlowText>
    </span>
  );
  if (only !== undefined && another === undefined && slot.count === 1)
    return (
      <HoverCard open={isShown} onOpenChange={onShownChange}>
        <HoverCardTrigger
          {...beadHover}
          render={
            <Link
              {...bead}
              href={buildAuctionRoute({ auctionId: only.auctionId })}
              aria-label={[name, only.organization, noticeWord(only, isMany)?.text]
                .filter(Boolean)
                .join(', ')}
            />
          }
        >
          {count}
        </HoverCardTrigger>
        <HoverCardContent variant='kit' className={PANEL} sideOffset={6}>
          <HourNotices
            slot={slot}
            note={note}
            more={more}
            isMany={isMany}
            title={<p className='text-subhead font-bold text-ink-1'>{name}</p>}
          />
        </HoverCardContent>
      </HoverCard>
    );
  return (
    <Popover open={isShown} onOpenChange={onShownChange}>
      <PopoverTrigger
        appearance='plain'
        openOnHover
        {...beadHover}
        render={
          <Button variant='ghost' interaction='quiet' {...bead} aria-label={slotName(slot)} />
        }
      >
        {count}
      </PopoverTrigger>
      <PopoverContent variant='kit' align='center' className={PANEL}>
        <HourNotices
          slot={slot}
          note={note}
          more={more}
          isMany={isMany}
          title={<PopoverTitle className='text-subhead font-bold text-ink-1'>{name}</PopoverTitle>}
        />
      </PopoverContent>
    </Popover>
  );
}
