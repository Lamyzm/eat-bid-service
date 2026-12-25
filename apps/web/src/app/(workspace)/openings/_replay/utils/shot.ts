/**
 * @module 책임: 재생의 한 시각을 그림이 읽는 값 — 찍힌 점, 넓힌 정도, 그은 하한선, 가라앉은 정도, 번호 칸의 사라짐 — 으로 바꾼다. 무엇을 어디에 칠할지는 모른다.
 */
import { easeInOut, easeOut, share } from '@/app/(workspace)/openings/_utils/easing';

import type { Timeline } from './timeline';

export interface Shot {
  readonly time: number;
  /** 넣은 값이 찍힌 몫이다. */
  readonly placed: number;
  /** 하한과 낙찰 둘레로 넓힌 정도다. */
  readonly zoom: number;
  /** 넓힌 뒤 결과 장면의 자리로 물러난 정도다. */
  readonly settled: number;
  /** 왼쪽에서 오른쪽으로 그은 하한선의 길이다. */
  readonly line: number;
  /** 하한미달이 가라앉은 정도다. */
  readonly sunk: number;
  /** 예정가격 글이 나온 정도다. */
  readonly planned: number;
  /** 번호 칸이 낙찰을 보이려고 비켜난 정도와, 그 뒤 결과 장면의 모습으로 돌아온 정도다. */
  readonly drawGone: number;
  readonly drawBack: number;
}

const ZOOM = { closer: 1_500, back: 800 };
const LINE = 700;
const SINK = 700;
const PLANNED = 300;
const DRAW = { leaves: 400, waits: 500, returns: 600 };

export function shotAt(timeline: Timeline, time: number): Shot {
  const { awarded, awardStart, pullBack, bidsPlaced, floorLine, belowFloor, drawRests } = timeline;
  const settled = awarded ? easeInOut(share((time - pullBack) / ZOOM.back)) : 0;
  const closer = awarded ? easeInOut(share((time - awardStart) / ZOOM.closer)) : 0;
  return {
    time,
    placed: share(time / bidsPlaced),
    zoom: time < pullBack ? closer : awarded ? 1 - settled : 0,
    settled,
    line: easeOut(share((time - floorLine) / LINE)),
    sunk: share((time - belowFloor) / SINK),
    planned: share((time - belowFloor) / PLANNED),
    drawGone: share((time - drawRests) / DRAW.leaves),
    drawBack: share((time - drawRests - DRAW.waits) / DRAW.returns)
  };
}
