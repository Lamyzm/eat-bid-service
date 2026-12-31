/** @module 책임: 하루 그림의 줄 하나를 다시 보기가 넓어지기 시작하는 자리로 바꾼다. 표시의 높이와 가로 자리는 하루 그림이 그린 그대로다. */
import type { Curtain, DayLane } from '@/app/(workspace)/openings/_utils/curtain';

import { alongOf, type Lane } from './lanes';
import { isSpread } from './layout';
import { crowdMark } from './paint-marks';
import { heightOf, type Stage } from './stage';

/** 줄 바탕은 눈금보다 위아래로 이만큼 길다. */
const REACH = 7;
const LEAST_WIDTH = 2;

export function curtainOf(
  stage: Stage,
  lane: Lane,
  x: number,
  drawn: Pick<DayLane, 'layers' | 'whole'>
): Curtain {
  const { layout, plotBottom } = stage;
  const { unit, plotTop, laneWidth } = layout;
  const width = Math.max(laneWidth, LEAST_WIDTH * unit);
  const spread = isSpread(layout);
  return {
    lane: {
      x: x - width / 2,
      y: plotTop - REACH * unit,
      width,
      height: plotBottom - plotTop + 2 * REACH * unit,
      radius: Math.min(width / 2, REACH * unit)
    },
    day: {
      ...drawn,
      heightOf: (percent) => heightOf(stage, lane, percent - lane.floor),
      acrossOf: (turn, count) => (spread ? x + alongOf(turn, count) * laneWidth : x),
      mark: crowdMark(layout)
    }
  };
}
