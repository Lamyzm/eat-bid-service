/**
 * @module 책임: 하루의 마감 시각을 둥근 다이얼에 놓는다. 접힌 칸과 펼친 칸이 같은 것을 쓴다. 고리는 칸을 따라 커지는 SVG이고, 구슬·글자·바늘은 그 위에 겹친
 * HTML이라 칸이 좁아도 글자가 13px 아래로 내려가지 않는다. 바늘이 가리킬 시각과 가운데 글은 부르는 쪽이 준다.
 */
import type { CSSProperties, ReactNode, Ref } from 'react';

import { cn } from '@/shared/lib/cn';
import { groupDigits } from '@/shared/lib/number-format';
import { FlowText } from '@/shared/ui/flow-number';
import { growsOnce } from '@/shared/ui/stay-grown';

import {
  beadRadius,
  dialAngle,
  dialArc,
  dialPlace,
  dialRange,
  labelPlace,
  RING_RADIUS,
  type DialSize
} from '../utils/dial-geometry';
import type { HourSlot, HourState } from '../utils/day-board';
import { hourShare, hoursIn } from '../utils/hour-range';

/** 마감한 시각은 바탕 쪽으로 물러나고 마감 전은 희다. 고른 시각만 호박색이다. */
const AHEAD = 'bg-tile-mark text-tile-ground';
const BEAD: Readonly<Record<HourState, string>> = {
  past: 'bg-(--eb-tile-blue-past) text-(--eb-tile-blue-on-past)',
  next: AHEAD,
  ahead: AHEAD
};
const PICKED = 'bg-tile-won text-tile-on-won';

/** 범례의 점이다. 구슬과 같은 색을 쓴다. */
export const LEGEND_BEADS = [
  { name: '마감', className: 'bg-(--eb-tile-blue-past)' },
  { name: '마감 전', className: 'bg-tile-mark' },
  { name: '고른 시각', className: 'bg-tile-won' }
] as const;

export interface DialFaceProps {
  readonly hours: readonly HourSlot[];
  readonly size?: DialSize;
  /** 바늘과 호박색 구슬이 설 시각이다. 가리킬 시각이 없으면 null이고 바늘도 없다. */
  readonly hour: number | null;
  /** 고리를 채울 지금 시각(시, 분은 소수)이다. 오늘이 아닌 날의 다이얼은 채우지 않아 null이다. */
  readonly nowHour: number | null;
  /** 가운데 글이다. */
  readonly center: ReactNode;
  /** 구슬 위에 겹칠 단추다. 고리에 꼭 맞는 상자 안에 선다. */
  readonly children: ReactNode;
  readonly ref?: Ref<HTMLDivElement>;
}

export function DialFace({
  hours,
  size = 'full',
  hour,
  nowHour,
  center,
  children,
  ref
}: DialFaceProps) {
  const range = dialRange(hours);
  const start = dialAngle(range.from, range);
  const countAt = new Map(hours.map((entry) => [entry.hour, entry.count]));
  return (
    <div data-slot='dial' data-size={size}>
      <div ref={ref} data-slot='dial-ring'>
        <svg viewBox={`0 0 ${2 * RING_RADIUS} ${2 * RING_RADIUS}`} aria-hidden>
          <path d={dialArc(start, -start)} className='stroke-tile-track' />
          {nowHour === null || nowHour <= range.from ? null : (
            <path
              data-slot='dial-fill'
              d={dialArc(start, -start)}
              pathLength={1}
              strokeDasharray='1 1'
              className='stroke-tile-mark'
              style={{ strokeDashoffset: (1 - hourShare(nowHour, range)).toFixed(4) }}
              {...growsOnce}
            />
          )}
        </svg>
        {hour === null ? null : (
          <span
            aria-hidden
            data-slot='dial-hand'
            style={
              {
                rotate: `${dialAngle(hour, range).toFixed(2)}deg`,
                '--dial-start': `${start}deg`,
                '--dial-bead': beadRadius(countAt.get(hour) ?? 0, range, size)
              } as CSSProperties
            }
            {...growsOnce}
          />
        )}
        {hoursIn(range).map((labelled) => {
          const count = countAt.get(labelled) ?? 0;
          return (
            <span
              key={labelled}
              data-slot='dial-label'
              data-picked={labelled === hour || undefined}
              className={count === 0 ? 'text-tile-sub' : undefined}
              style={labelPlace(dialAngle(labelled, range), count, range, size)}
            >
              {labelled}시
            </span>
          );
        })}
        {hours.map((entry) => (
          <span
            key={entry.hour}
            data-slot='dial-bead'
            data-picked={entry.hour === hour || undefined}
            className={cn(entry.hour === hour ? PICKED : BEAD[entry.state])}
            style={
              {
                ...dialPlace(dialAngle(entry.hour, range)),
                '--dial-bead': beadRadius(entry.count, range, size)
              } as CSSProperties
            }
          >
            <FlowText>{groupDigits(entry.count)}</FlowText>
          </span>
        ))}
        <div data-slot='dial-center'>{center}</div>
        {children}
      </div>
    </div>
  );
}
