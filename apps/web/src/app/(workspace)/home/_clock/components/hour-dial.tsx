/**
 * @module 책임: 펼친 시계에서 시간대를 고르는 큰 다이얼이다. 구슬마다 단추라 누르거나 Tab으로 고르고, 그림 어디서든 끌면 바늘이 가까운 시간대를 따라온다.
 */
'use client';

import { formatCount } from '@/shared/lib/number-format';
import { Button } from '@/shared/ui/button';
import { FlowText } from '@/shared/ui/flow-number';

import { useDialHour } from '../hooks/use-dial-hour';
import { dialAngle, dialPoint, dialRange, RING_RADIUS } from '../utils/dial-geometry';
import { HOUR_STATE_LABEL, type DialHour } from '../utils/opening-clock';
import { dialPlace, DialText, OpeningDial } from './opening-dial';

export function HourDial({
  hours,
  hour,
  nowHour,
  onPick
}: {
  readonly hours: readonly DialHour[];
  readonly hour: number;
  readonly nowHour: number | null;
  readonly onPick: (hour: number) => void;
}) {
  const { dial, handlers } = useDialHour({ hours, hour, onPick });
  const range = dialRange(hours);
  return (
    <div
      role='group'
      aria-label='개찰 시각'
      className='flex min-h-0 w-full flex-1 cursor-grab touch-none select-none active:cursor-grabbing'
      {...handlers}
    >
      <OpeningDial ref={dial} hours={hours} hour={hour} nowHour={nowHour}>
        <DialText x={200} y={188} units={56} className='font-extrabold tracking-tighter'>
          <FlowText roll='digits'>{`${hour}시`}</FlowText>
        </DialText>
        <DialText x={200} y={234} units={17} className='text-tile-sub'>
          <FlowText roll='digits'>
            {formatCount(hours.find((entry) => entry.hour === hour)?.count ?? 0)}
          </FlowText>
        </DialText>
        {hours.map((entry) => (
          <Button
            key={entry.hour}
            variant='ghost'
            interaction='quiet'
            data-hour={entry.hour}
            aria-label={`${entry.hour}시 ${formatCount(entry.count)}, ${HOUR_STATE_LABEL[entry.state]}`}
            aria-pressed={entry.hour === hour}
            className='absolute size-11 -translate-1/2 rounded-full p-0 hover:bg-(--eb-tile-blue-hover) focus-visible:outline-3 focus-visible:outline-tile-ink focus-visible:outline-solid'
            style={dialPlace(dialPoint(dialAngle(entry.hour, range), RING_RADIUS))}
            onClick={() => onPick(entry.hour)}
          />
        ))}
      </OpeningDial>
    </div>
  );
}
