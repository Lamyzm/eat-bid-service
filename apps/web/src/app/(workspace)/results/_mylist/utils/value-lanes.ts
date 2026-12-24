/**
 * @module 책임: 공고가 많은 기간의 점 그림을 겹치지 않게 여러 줄로 접는다 — 한 줄에 놓을 공고 수, 줄 수, 줄의 날짜 이름 — 와 하한에서 떨어진 만큼을
 * 세로 자리로 바꾸는 눈금을 정한다. 공고 하나가 가로 한 자리를 차지한다.
 */
import { openingDay } from '@/app/(workspace)/results/_utils/kst-text';

/** 길이는 모두 rem이다. 큰 창에서 글자가 커지면 줄과 점도 함께 커져 이름표가 겹치지 않는다. */
/* 줄의 가장 낮은 높이다. 판에 자리가 남으면 줄들이 나눠 갖는다. */
export const LANE_HEIGHT = 6.5;
/** 공고 하나의 가장 좁은 자리다. 낙찰이 아닌 점의 지름보다 넓어 이웃한 점이 닿지 않는다. */
const SLOT = 0.4375;
/** 한 번에 그리는 공고 수다. 넘으면 늦게 개찰한 것부터 그린다. */
export const DRAWN = 600;

export interface Lanes {
  readonly perLane: number;
  readonly count: number;
}

export function lanesOf(notices: number, width: number): Lanes {
  const fits = Math.max(1, Math.floor(width / SLOT));
  const count = Math.max(1, Math.ceil(notices / fits));
  // 마지막 줄만 짧게 남지 않게 고르게 나눈다.
  return { count, perLane: Math.max(1, Math.ceil(notices / count)) };
}

const FINE = 0.03;
const REACH = 2.6;

/** 하한이 0, 맨 위가 1, 맨 아래가 -1이다. 하한 가까이를 넓게 보이려고 로그로 줄인다. */
export function levelOf(gap: number): number {
  const level = Math.log1p(Math.abs(gap) / FINE) / Math.log1p(REACH / FINE);
  return Math.sign(gap) * Math.min(1, level);
}

export const LANE_TICKS = [
  { gap: 1, label: '+1%p' },
  { gap: 0.1, label: '+0.1' },
  { gap: 0, label: '하한' },
  { gap: -1, label: '−1' }
] as const;

/** 줄 안의 세로 자리(0이 맨 위, 1이 맨 아래)다. */
export const laneY = (level: number) => (level >= 0 ? 0.56 - level * 0.48 : 0.56 - level * 0.36);

const monthDay = (openedAt: string) => {
  const [, month, day] = openingDay(openedAt).split('-');
  return `${Number(month)}.${Number(day)}`;
};

/** 줄마다 처음과 마지막 개찰일이다: `12.1~12.8`. */
export function laneDays(
  notices: readonly { readonly openedAt: string }[],
  { count, perLane }: Lanes
): readonly string[] {
  return Array.from({ length: count }, (_, lane) => {
    const own = notices.slice(lane * perLane, (lane + 1) * perLane);
    const [first, last] = [own[0], own.at(-1)];
    if (first === undefined || last === undefined) return '';
    const [from, to] = [monthDay(first.openedAt), monthDay(last.openedAt)];
    return from === to ? from : `${from}~${to}`;
  });
}
