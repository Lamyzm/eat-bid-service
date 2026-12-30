/**
 * @module 책임: 마감 시각을 260도 다이얼의 자리로 옮긴다. 자리는 고리에 꼭 맞는 정사각형 상자의 `left`·`top`이다. 고리는 칸을 따라 커지고 구슬과 글자는 rem이라,
 * 큰 창에서도 글자만 커지지 않는다. 다이얼의 범위는 접힌 칸의 시각 줄과 같다(`hour-line.ts`).
 */
import { hourRange, hourShare, type HourRange } from './hour-line';

const SWEEP = 260;
/** 고리 그림의 반지름이다. 그림은 한 변이 이 두 배인 정사각형이다. */
export const RING_RADIUS = 100;

export type DialRange = HourRange;

export function dialRange(hours: readonly { readonly hour: number }[]): DialRange {
  return hourRange(hours.map((entry) => entry.hour));
}

/** 고리 위의 각도다. 위가 0도이고 시계 방향이다. 고리 밖의 시각은 끝에 멈춘다. */
export function dialAngle(hour: number, range: DialRange): number {
  return hourShare(hour, range) * SWEEP - SWEEP / 2;
}

/** 서버와 브라우저의 마지막 자리가 어긋나면 hydration 경고가 난다. 그림에 넉넉한 네 자리로 끊는다. */
function round(value: number): number {
  return Math.round(value * 10_000) / 10_000;
}

/** 가운데에서 그 각도로 한 발 나간 방향이다. `right`는 오른쪽, `up`은 위쪽이다. */
function direction(angle: number): { readonly right: number; readonly up: number } {
  const radian = (angle * Math.PI) / 180;
  return { right: round(Math.sin(radian)), up: round(Math.cos(radian)) };
}

/** 고리 그림 안에서 두 각도를 잇는 호다. */
export function dialArc(fromAngle: number, toAngle: number): string {
  const point = (angle: number) => {
    const { right, up } = direction(angle);
    return `${round(RING_RADIUS * (1 + right))} ${round(RING_RADIUS * (1 - up))}`;
  };
  const large = toAngle - fromAngle > 180 ? 1 : 0;
  return `M${point(fromAngle)}A${RING_RADIUS} ${RING_RADIUS} 0 ${large} 1 ${point(toAngle)}`;
}

/** CSS의 자리다. */
export interface DialPlace {
  readonly left: string;
  readonly top: string;
}

/** 고리 위의 자리다. @param outward 고리에서 바깥으로 더 나갈 길이(CSS)다. */
export function dialPlace(angle: number, outward = '0rem'): DialPlace {
  const { right, up } = direction(angle);
  return {
    left: `calc(50% + ${right} * (50% + ${outward}))`,
    top: `calc(50% - ${up} * (50% + ${outward}))`
  };
}

/** 구슬의 반지름(CSS)이다. 공고가 한 건 늘 때마다 같은 만큼 커지고, 하루 수백 건이어도 옆 시각을 덮지 않게 멈춘다. */
export function beadRadius(count: number, range: DialRange): string {
  const step = SWEEP / (range.to - range.from);
  // 옆 구슬까지 거리의 절반이 고리 폭의 몇 %인가다. 그 0.88배까지만 커진다.
  const most = round(Math.sin((step / 2) * (Math.PI / 180)) * 50 * 0.88);
  return `min(${Math.min(34, 14 + count * 2) / 16}rem, ${most}%)`;
}

/** 시각 글의 자리다. 구슬이 클수록, 글이 옆으로 놓이는 양옆일수록 고리에서 멀어진다. @param count 그 시각의 공고 수다. 없으면 0이다. */
export function labelPlace(angle: number, count: number, range: DialRange): DialPlace {
  const beside = round(Math.abs(direction(angle).right) * 0.8125);
  return dialPlace(
    angle,
    count === 0
      ? `${1.125 + beside}rem`
      : `${beadRadius(count, range)} + ${round(0.8125 + beside)}rem`
  );
}

/** 가운데에서 잰 자리에 가장 가까운 시간대다. 바늘을 끌 때 쓴다. `x`는 오른쪽, `y`는 아래쪽이 크다. */
export function nearestHour(
  { x, y }: { readonly x: number; readonly y: number },
  hours: readonly number[],
  range: DialRange
): number | null {
  const angle = (Math.atan2(x, -y) * 180) / Math.PI;
  return hours.reduce<number | null>((nearest, hour) => {
    if (nearest === null) return hour;
    const distance = (candidate: number) => Math.abs(dialAngle(candidate, range) - angle);
    return distance(hour) < distance(nearest) ? hour : nearest;
  }, null);
}
