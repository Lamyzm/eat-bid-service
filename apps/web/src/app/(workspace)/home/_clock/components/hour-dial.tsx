/**
 * @module 책임: 펼친 시계에서 시각을 고르는 큰 다이얼이다. 구슬마다 단추라 누르거나 Tab으로 고르고, 그림 어디서든 끌면 바늘이 가까운 시각을 따라온다. 휴대폰에서 위아래로
 * 밀면 칸이 스크롤된다.
 */
'use client';

import { formatCount } from '@/shared/lib/number-format';
import { Button } from '@/shared/ui/button';
import { FlowText } from '@/shared/ui/flow-number';

import { useDialHour } from '../hooks/use-dial-hour';
import { dialAngle, dialPlace, dialRange } from '../utils/dial-geometry';
import type { HourSlot } from '../utils/day-board';
import { slotName } from '../utils/slot-note';
import { DialFace } from './dial-face';

export function HourDial({
  hours,
  hour,
  nowHour,
  onPick
}: {
  readonly hours: readonly HourSlot[];
  readonly hour: number;
  readonly nowHour: number | null;
  readonly onPick: (hour: number) => void;
}) {
  const { dial, handlers } = useDialHour({ hours, hour, onPick });
  const range = dialRange(hours);
  return (
    <div
      role='group'
      aria-label='마감 시각'
      className='flex min-h-0 w-full flex-1 cursor-grab touch-none select-none active:cursor-grabbing max-lg:touch-pan-y'
      {...handlers}
    >
      <DialFace
        ref={dial}
        hours={hours}
        hour={hour}
        nowHour={nowHour}
        center={
          <>
            <p data-slot='dial-hour'>
              <FlowText roll='digits'>{`${hour}시`}</FlowText>
            </p>
            <p>
              <FlowText roll='digits'>
                {formatCount(hours.find((entry) => entry.hour === hour)?.count ?? 0)}
              </FlowText>
            </p>
          </>
        }
      >
        {hours.map((entry) => (
          <Button
            key={entry.hour}
            variant='ghost'
            interaction='quiet'
            data-hour={entry.hour}
            aria-label={slotName(entry)}
            aria-pressed={entry.hour === hour}
            className='absolute size-11 -translate-1/2 rounded-full p-0 hover:bg-(--eb-tile-blue-hover) focus-visible:outline-3 focus-visible:outline-tile-ink focus-visible:outline-solid'
            style={dialPlace(dialAngle(entry.hour, range))}
            onClick={() => onPick(entry.hour)}
          />
        ))}
      </DialFace>
    </div>
  );
}
