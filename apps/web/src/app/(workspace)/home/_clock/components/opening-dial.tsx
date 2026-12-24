/**
 * @module 책임: 하루의 개찰 시간대를 270도 다이얼에 놓는다. 고리와 구슬은 자리에 맞춰 줄고 느는 SVG이고 글자는 그 위에 겹친 HTML이라, 그림이 작아져도
 * 글자는 12px 아래로 내려가지 않는다. 바늘이 가리킬 시간대와 가운데 글은 부르는 쪽이 준다.
 */
import type { CSSProperties, ReactNode, Ref } from 'react';

import { cn } from '@/shared/lib/cn';
import { groupDigits } from '@/shared/lib/number-format';
import { FlowText } from '@/shared/ui/flow-number';
import { stayGrown } from '@/shared/ui/stay-grown';

import {
  beadRadius,
  DIAL_VIEW,
  dialAngle,
  dialArc,
  dialPoint,
  dialRange,
  dialShare,
  LABEL_RADIUS,
  RING_RADIUS
} from '../utils/dial-geometry';
import type { DialHour, HourState } from '../utils/opening-clock';
import './opening-dial.css';

/** 결과가 나온 시간대는 바탕 쪽으로 물러나고, 결과를 기다리는 시간대는 테두리만 밝고, 개찰 전은 가장 밝다. */
const PAST = 'text-(--eb-tile-blue-past)';
const BEAD: Readonly<Record<HourState, string>> = {
  resulted: `${PAST} fill-current stroke-tile-ground`,
  awaiting: `${PAST} fill-tile-ground stroke-current`,
  before: 'fill-tile-mark stroke-tile-ground'
};
/** 범례의 점이다. 구슬과 같은 색을 쓴다. */
export const LEGEND_BEAD: Readonly<Record<HourState, string>> = {
  resulted: `${PAST} bg-current`,
  awaiting: `${PAST} border-2 border-current`,
  before: 'bg-tile-mark'
};
const PICKED_BEAD = 'fill-tile-won stroke-tile-ground';

/** 구슬 위 건수의 글자색이다. 결과가 나온 구슬은 바탕이 옅은 파랑이라 칸 바탕색으로는 흐려, 더 짙은 남색을 쓴다. */
const COUNT_INK: Readonly<Record<HourState, string>> = {
  resulted: 'text-(--eb-tile-blue-on-past)',
  awaiting: 'text-tile-ink',
  before: 'text-tile-ground'
};

/** 그림 좌표로 `units`만큼 큰 글자다. 자리가 좁아지면 12px에서 멈춘다. */
function textSize(units: number): string {
  const width = ((units / DIAL_VIEW.width) * 100).toFixed(2);
  const height = ((units / DIAL_VIEW.height) * 100).toFixed(2);
  return `max(0.75rem, min(${width}cqw, ${height}cqh))`;
}

/** 그림 좌표를 겹친 HTML의 자리로 바꾼다. */
export function dialPlace({ x, y }: { readonly x: number; readonly y: number }): CSSProperties {
  return {
    left: `${(((x - DIAL_VIEW.left) / DIAL_VIEW.width) * 100).toFixed(3)}%`,
    top: `${(((y - DIAL_VIEW.top) / DIAL_VIEW.height) * 100).toFixed(3)}%`
  };
}

/** 다이얼 위의 글자 하나다. 좌표는 그림과 같다. */
export function DialText({
  x,
  y,
  units,
  className,
  children
}: {
  readonly x: number;
  readonly y: number;
  readonly units: number;
  readonly className?: string;
  readonly children: ReactNode;
}) {
  return (
    <span
      className={cn('absolute -translate-1/2 leading-none whitespace-nowrap', className)}
      style={{ ...dialPlace({ x, y }), fontSize: textSize(units) }}
    >
      {children}
    </span>
  );
}

export interface OpeningDialProps {
  readonly hours: readonly DialHour[];
  /** 바늘과 호박색 구슬이 설 시간대다. 가리킬 것이 없으면 null이다. */
  readonly hour: number | null;
  /** 고리를 채울 지금 시각(시, 분은 소수)이다. 오늘이 아닌 날의 다이얼은 채우지 않아 null이다. */
  readonly nowHour: number | null;
  /** 가운데 글이다(`DialText`). */
  readonly children: ReactNode;
  readonly ref?: Ref<HTMLDivElement>;
}

export function OpeningDial({ hours, hour, nowHour, children, ref }: OpeningDialProps) {
  const range = dialRange(hours);
  const start = dialAngle(range.from, range);
  return (
    <div className='grid size-full min-h-0 flex-1 place-items-center [container-type:size]'>
      <div
        ref={ref}
        className='relative font-bold tabular-nums'
        style={{
          width: `min(100cqw, 100cqh * ${(DIAL_VIEW.width / DIAL_VIEW.height).toFixed(4)})`,
          aspectRatio: `${DIAL_VIEW.width} / ${DIAL_VIEW.height}`
        }}
      >
        <svg
          viewBox={`${DIAL_VIEW.left} ${DIAL_VIEW.top} ${DIAL_VIEW.width} ${DIAL_VIEW.height}`}
          aria-hidden
          className='size-full'
        >
          <g fill='none' strokeWidth='8' strokeLinecap='round'>
            <path d={dialArc(start, -start)} className='stroke-tile-track' />
            {nowHour === null || nowHour <= range.from ? null : (
              <path
                data-slot='dial-fill'
                d={dialArc(start, -start)}
                pathLength={1}
                strokeDasharray='1 1'
                className='stroke-tile-mark'
                style={{ strokeDashoffset: (1 - dialShare(nowHour, range)).toFixed(4) }}
                onAnimationEnd={stayGrown}
              />
            )}
          </g>
          {hour === null ? null : (
            <path
              data-slot='dial-hand'
              d='M200 92V58'
              strokeWidth='10'
              strokeLinecap='round'
              className='origin-[200px_200px] stroke-tile-won'
              style={
                {
                  rotate: `${dialAngle(hour, range).toFixed(2)}deg`,
                  '--dial-start': `${start}deg`
                } as CSSProperties
              }
              onAnimationEnd={stayGrown}
            />
          )}
          {hours.map((entry) => {
            const { x, y } = dialPoint(dialAngle(entry.hour, range), RING_RADIUS);
            return (
              <circle
                key={entry.hour}
                cx={x}
                cy={y}
                r={beadRadius(entry.count)}
                strokeWidth='5'
                data-slot='dial-bead'
                className={entry.hour === hour ? PICKED_BEAD : BEAD[entry.state]}
              />
            );
          })}
        </svg>
        {Array.from({ length: range.to - range.from + 1 }, (_, index) => range.from + index).map(
          (labelled) => (
            <DialText
              key={labelled}
              {...dialPoint(dialAngle(labelled, range), LABEL_RADIUS)}
              units={14}
              className='text-tile-sub'
            >
              {labelled}시
            </DialText>
          )
        )}
        {hours.map((entry) => (
          <DialText
            key={entry.hour}
            {...dialPoint(dialAngle(entry.hour, range), RING_RADIUS)}
            units={entry.count > 9 ? 18 : 15}
            className={entry.hour === hour ? 'text-tile-on-won' : COUNT_INK[entry.state]}
          >
            <FlowText>{groupDigits(entry.count)}</FlowText>
          </DialText>
        ))}
        {children}
      </div>
    </div>
  );
}
