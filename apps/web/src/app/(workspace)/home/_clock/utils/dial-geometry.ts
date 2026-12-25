/**
 * @module 책임: 개찰 시각을 270도 다이얼의 그림 좌표로 옮긴다. 다이얼은 8시부터 15시까지이고, 그 밖의 시각에 개찰하는 공고가 있으면 그만큼 넓혀 구슬이 고리
 * 밖으로 나가지 않는다.
 */
export const DIAL_VIEW = { left: -36, top: -36, width: 472, height: 402 } as const;
export const RING_RADIUS = 178;
export const LABEL_RADIUS = 222;
const CENTER = 200;
const SWEEP = 270;

export interface DialRange {
  readonly from: number;
  readonly to: number;
}

export function dialRange(hours: readonly { readonly hour: number }[]): DialRange {
  const listed = hours.map((entry) => entry.hour);
  return { from: Math.min(8, ...listed), to: Math.max(15, ...listed) };
}

/** 고리 위의 각도다. 위가 0도이고 시계 방향이다. 고리 밖의 시각은 끝에 멈춘다. */
export function dialAngle(hour: number, { from, to }: DialRange): number {
  const place = (Math.min(to, Math.max(from, hour)) - from) / (to - from);
  return place * SWEEP - SWEEP / 2;
}

/** 고리에서 그 시각까지가 차지하는 몫(0~1)이다. */
export function dialShare(hour: number, range: DialRange): number {
  return (dialAngle(hour, range) + SWEEP / 2) / SWEEP;
}

/** 서버와 브라우저의 마지막 자리가 어긋나면 hydration 경고가 난다. 그림에 넉넉한 두 자리로 끊는다. */
function round(value: number): number {
  return Math.round(value * 100) / 100;
}

export function dialPoint(
  angle: number,
  radius: number
): { readonly x: number; readonly y: number } {
  const radian = ((angle - 90) * Math.PI) / 180;
  return {
    x: round(CENTER + radius * Math.cos(radian)),
    y: round(CENTER + radius * Math.sin(radian))
  };
}

export function dialArc(fromAngle: number, toAngle: number): string {
  const start = dialPoint(fromAngle, RING_RADIUS);
  const end = dialPoint(toAngle, RING_RADIUS);
  const large = toAngle - fromAngle > 180 ? 1 : 0;
  return `M${start.x} ${start.y}A${RING_RADIUS} ${RING_RADIUS} 0 ${large} 1 ${end.x} ${end.y}`;
}

/** 구슬 크기는 공고 수의 제곱근을 따라 넓이가 건수에 맞는다. 하루 수백 건이어도 옆 시간대를 덮지 않게 멈춘다. */
export function beadRadius(count: number): number {
  return Math.round(Math.min(34, 12 + Math.sqrt(count) * 3.4) * 10) / 10;
}

/** 그림 위의 점에 가장 가까운 시간대다. 바늘을 끌 때 쓴다. */
export function nearestHour(
  point: { readonly x: number; readonly y: number },
  hours: readonly number[],
  range: DialRange
): number | null {
  const raw = (Math.atan2(point.y - CENTER, point.x - CENTER) * 180) / Math.PI + 90;
  const angle = raw > 180 ? raw - 360 : raw;
  return hours.reduce<number | null>((nearest, hour) => {
    if (nearest === null) return hour;
    const distance = (candidate: number) => Math.abs(dialAngle(candidate, range) - angle);
    return distance(hour) < distance(nearest) ? hour : nearest;
  }, null);
}
