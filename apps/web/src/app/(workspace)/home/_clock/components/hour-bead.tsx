/**
 * @module 책임: 접힌 다이얼의 구슬 하나를 짚고 누르는 자리다. 짚으면 그 시각의 학교가 뜨고 누르면 열린 채 고정된다. 공고가 하나뿐인 시각은 누르면 바로 그 공고로 간다.
 */
'use client';

import Link from 'next/link';
import type { CSSProperties, ReactNode } from 'react';

import { formatCount } from '@/shared/lib/number-format';
import { beadHover } from '@/shared/lib/time-policy';
import { Button } from '@/shared/ui/button';
import { HoverCard, HoverCardContent, HoverCardTrigger } from '@/shared/ui/hover-card';
import { Popover, PopoverContent, PopoverTitle, PopoverTrigger } from '@/shared/ui/popover';

import { useAuctionRoute } from '@/app/(workspace)/home/_hooks/use-auction-route';
import type { HourSlot } from '../utils/day-board';
import { noticeWord } from '../utils/notice-word';
import { slotName } from '../utils/slot-note';
import { HourNotices } from './hour-notices';

/** 구슬과 건수는 다이얼이 그린다. 이 자리는 누를 넓이와 짚었을 때의 테(`day-dial.css`)만 낸다. */
const BEAD =
  'size-(--bead-hit) rounded-full border-0 p-0 outline-none hover:bg-transparent focus-visible:ring-0 aria-expanded:bg-transparent';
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
  const auctionRoute = useAuctionRoute();
  const [only, another] = slot.notices;
  const bead = {
    'data-slot': 'hour-bead',
    'data-state': slot.state,
    className: BEAD,
    style
  } as const;
  const name = `${slot.hour}시 ${formatCount(slot.count)}`;
  if (only !== undefined && another === undefined && slot.count === 1)
    return (
      <HoverCard open={isShown} onOpenChange={onShownChange}>
        <HoverCardTrigger
          {...beadHover}
          render={
            <Link
              {...bead}
              href={auctionRoute(only.auctionId)}
              aria-label={[name, only.organization, noticeWord(only, isMany)?.text]
                .filter(Boolean)
                .join(', ')}
            />
          }
        />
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
      />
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
