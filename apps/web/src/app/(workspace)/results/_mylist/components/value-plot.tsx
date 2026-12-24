/** @module 책임: 공고마다의 점을 접은 줄에 놓고 줄의 눈금과 날짜를 적는다. 점의 뜻과 건수는 그림 밖의 글이 말하므로 그림은 읽기 도구에서 숨긴다. */
'use client';

import { useCallback, useMemo, type CSSProperties } from 'react';

import type { Canvas } from '@/app/(workspace)/results/_utils/canvas';
import { useMovingDots } from '../hooks/use-moving-dots';
import { useWidth } from '../hooks/use-width';
import { lookOf, type DotTarget, type MovingDot } from '../utils/moving-dots';
import { paintLanes } from '../utils/paint-lanes';
import type { ValueNotice, ValueSide } from '../utils/value-dots';
import {
  LANE_HEIGHT,
  LANE_TICKS,
  laneDays,
  laneY,
  lanesOf,
  levelOf,
  type Lanes
} from '../utils/value-lanes';
import './value-plot.css';

export function ValuePlot({
  notices,
  side
}: {
  readonly notices: readonly ValueNotice[];
  readonly side: ValueSide;
}) {
  const [measure, width] = useWidth();
  const lanes = width === null ? null : lanesOf(notices.length, width);
  const days = lanes === null ? [] : laneDays(notices, lanes);
  return (
    <div
      aria-hidden
      data-slot='value-plot'
      data-measuring={lanes === null || undefined}
      style={{ '--lane': `${LANE_HEIGHT}rem` } as CSSProperties}
    >
      <div data-slot='value-names'>
        {days.map((text, lane) => (
          // oxlint-disable-next-line react/no-array-index-key -- 줄은 차례가 곧 정체이고 자리를 바꾸지 않는다
          <div key={lane} data-slot='value-lane'>
            {LANE_TICKS.map(({ gap, label }) => (
              <span
                key={label}
                className={gap === 0 ? 'font-bold text-ink-1' : undefined}
                style={{ '--at': laneY(levelOf(gap)) } as CSSProperties}
              >
                {label}
              </span>
            ))}
            <span data-slot='value-days' style={{ '--at': laneY(0) } as CSSProperties}>
              {text}
            </span>
          </div>
        ))}
      </div>
      <div ref={measure} data-slot='value-field'>
        {lanes === null ? null : <LaneCanvas notices={notices} side={side} lanes={lanes} />}
      </div>
    </div>
  );
}

function LaneCanvas({
  notices,
  side,
  lanes: { count, perLane }
}: {
  readonly notices: readonly ValueNotice[];
  readonly side: ValueSide;
  readonly lanes: Lanes;
}) {
  const targets = useMemo(
    () =>
      notices.map(({ auctionId, mine, replay }): DotTarget => {
        const spot = side === 'mine' ? mine : replay;
        return {
          auctionId,
          level: levelOf(spot.gap),
          look: lookOf(spot.result, side === 'mine'),
          trace: side === 'mine' ? 0 : 1
        };
      }),
    [notices, side]
  );
  const paint = useCallback(
    (canvas: Canvas, dots: readonly MovingDot[]) =>
      paintLanes(canvas, { perLane, lanes: count, notices }, dots),
    [perLane, count, notices]
  );
  return <canvas ref={useMovingDots(targets, paint)} />;
}
