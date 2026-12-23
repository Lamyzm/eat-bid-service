/**
 * @module 책임: 오늘 개찰 시각을 270도 다이얼에 놓고 가운데에 다음 개찰까지 남은 시간을 그린다. 고리는 자리에 맞춰 줄고 느는 SVG이고 글자는 그 위에
 * 겹친 HTML이라, 휴대폰에서 그림이 줄어도 글자는 12px 아래로 내려가지 않는다.
 */
import type { CSSProperties, ReactNode } from 'react';

import { cn } from '@/shared/lib/cn';

import {
  dialArc,
  dialPoint,
  hourAngle,
  DIAL_HOURS,
  NOW_HOUR,
  OPENINGS,
  type Opening
} from '../utils/openings';

const RING = 178;
/** 그림 좌표의 왼쪽 위와 크기다. 고리(400×400의 270도) 둘레에 시각 이름표 자리를 남긴다. */
const VIEW = { left: -46, top: -34, width: 492, height: 408 } as const;

/** 끝난 시각은 바탕 쪽으로 물러난 색, 다음 개찰은 호박, 남은 시각은 가장 밝은 색이다. */
const BEAD: Readonly<Record<Opening['state'], string>> = {
  done: 'fill-(--eb-tile-blue-past)',
  next: 'fill-tile-won',
  later: 'fill-tile-mark'
};
/** 구슬 위 건수의 글자색이다. 끝난 구슬은 바탕이 옅은 파랑이라 칸 바탕색으로는 흐리다. */
const COUNT_INK: Readonly<Record<Opening['state'], string>> = {
  done: 'text-(--eb-tile-blue-on-past)',
  next: 'text-tile-on-won',
  later: 'text-tile-ground'
};

/** 그림 좌표로 `units`만큼 큰 글자다. 자리가 좁아지면 12px에서 멈춘다. */
function textSize(units: number): string {
  const [width, height] = [VIEW.width, VIEW.height].map((side) => (units / side) * 100);
  return `max(0.75rem, min(${width?.toFixed(2)}cqw, ${height?.toFixed(2)}cqh))`;
}

function DialText({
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
  const style: CSSProperties = {
    left: `${((x - VIEW.left) / VIEW.width) * 100}%`,
    top: `${((y - VIEW.top) / VIEW.height) * 100}%`,
    fontSize: textSize(units)
  };
  return (
    <span
      className={cn('absolute -translate-1/2 leading-none whitespace-nowrap', className)}
      style={style}
    >
      {children}
    </span>
  );
}

export function OpeningDial() {
  const next = OPENINGS.find((opening) => opening.state === 'next');
  return (
    <div className='grid min-h-0 w-full flex-1 place-items-center [container-type:size]'>
      <div
        role='img'
        aria-label='다음 개찰까지 18분, 11시에 23건'
        className='relative font-bold tabular-nums'
        style={{
          width: `min(100cqw, 100cqh * ${VIEW.width / VIEW.height})`,
          aspectRatio: `${VIEW.width} / ${VIEW.height}`
        }}
      >
        <svg viewBox={Object.values(VIEW).join(' ')} aria-hidden className='size-full'>
          <g fill='none' strokeWidth='8' strokeLinecap='round'>
            <path d={dialArc(8, 15, RING)} className='stroke-tile-track' />
            <path d={dialArc(8, NOW_HOUR, RING)} className='stroke-tile-mark' />
          </g>
          {next === undefined ? null : (
            <path
              d='M200 92V58'
              strokeWidth='10'
              strokeLinecap='round'
              className='stroke-tile-won'
              transform={`rotate(${hourAngle(next.hour).toFixed(2)} 200 200)`}
            />
          )}
          {OPENINGS.map(({ hour, count, state }) => {
            const { x, y } = dialPoint(hour, RING);
            return (
              <circle
                key={hour}
                cx={x}
                cy={y}
                r={Math.round(13 + Math.sqrt(count) * 3.2)}
                strokeWidth='5'
                className={cn('stroke-tile-ground', BEAD[state])}
              />
            );
          })}
        </svg>
        {DIAL_HOURS.map((hour) => (
          <DialText key={hour} {...dialPoint(hour, 220)} units={19} className='text-tile-sub'>
            {hour}시
          </DialText>
        ))}
        {OPENINGS.map(({ hour, count, state }) => (
          <DialText
            key={hour}
            {...dialPoint(hour, RING)}
            units={state === 'next' ? 21 : 19}
            className={COUNT_INK[state]}
          >
            {count}
          </DialText>
        ))}
        <DialText x={200} y={186} units={66} className='font-extrabold tracking-number'>
          18분
        </DialText>
        <DialText x={200} y={236} units={19}>
          11:00에 23건
        </DialText>
      </div>
    </div>
  );
}
