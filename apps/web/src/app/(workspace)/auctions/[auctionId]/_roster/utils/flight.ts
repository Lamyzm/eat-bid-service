/**
 * @module 책임: 접힌 칸의 점이 명단의 제 업체 이름 옆으로 옮겨 가는 길과 매 순간의 자리를 셈한다(#1181). 두 곳에 다 보이는 업체는 옮겨 가고, 한 곳에만 보이는 업체는
 * 제자리에서 옅어지거나 나타난다.
 */
import type { ElapsedMilliseconds } from '@eatbid/domain';

export interface FlightStop {
  readonly key: string;
  readonly x: number;
  readonly y: number;
  readonly radius: number;
  readonly color: string;
  readonly opacity: number;
}

/** 움직이는 점이다. 떠난 곳의 색 위에 도착할 곳의 색이 `tint`만큼 덮인다. */
export interface FlyingDot extends FlightStop {
  readonly nextColor: string;
  readonly tint: number;
}

interface FlightMove {
  readonly from: FlightStop;
  readonly to: FlightStop;
  /** 떠나는 차례다. 첫 점이 0, 마지막 점이 1이다. */
  readonly turn: number;
}

/** 점 하나가 가는 시간과, 첫 점과 마지막 점이 떠나는 시간의 차이다. 더해서 0.5초를 넘지 않는다. */
const TRAVEL = 430;
const SPREAD = 60;
export const FLIGHT_TIME = (TRAVEL + SPREAD) as ElapsedMilliseconds;

const clear = (stop: FlightStop): FlightStop => ({ ...stop, opacity: 0 });

/** 뒤에 오는 점이 위에 그려진다. 색이 있는 점이 뒤에 서 있는 띠의 차례를 따른다. */
export function planFlight(
  starts: readonly FlightStop[],
  ends: readonly FlightStop[]
): readonly FlightMove[] {
  const startOf = new Map(starts.map((stop) => [stop.key, stop]));
  const endOf = new Map(ends.map((stop) => [stop.key, stop]));
  const keys = [...new Set([...starts, ...ends].map(({ key }) => key))];
  return keys.flatMap((key, index) => {
    const start = startOf.get(key);
    const end = endOf.get(key);
    const from = start ?? (end === undefined ? undefined : clear(end));
    const to = end ?? (start === undefined ? undefined : clear(start));
    if (from === undefined || to === undefined) return [];
    return [{ from, to, turn: index / Math.max(1, keys.length - 1) }];
  });
}

/** 칸이 줄어드는 빠르기에 맞춰 떠난다. 늦게 떠나면 닫을 때 점이 옆 칸 위에 떠 있다. */
function eased(part: number): number {
  return 1 - (1 - part) ** 3;
}

export function stopsAt(moves: readonly FlightMove[], elapsed: number): readonly FlyingDot[] {
  return moves.map(({ from, to, turn }) => {
    const part = eased(Math.min(1, Math.max(0, (elapsed - turn * SPREAD) / TRAVEL)));
    const mix = (left: number, right: number) => left + (right - left) * part;
    return {
      key: from.key,
      x: mix(from.x, to.x),
      y: mix(from.y, to.y),
      radius: mix(from.radius, to.radius),
      opacity: mix(from.opacity, to.opacity),
      color: from.color,
      nextColor: to.color,
      tint: part
    };
  });
}

/** 움직이던 점이 새 길을 떠날 때의 출발점이다. */
export function stopOf(dot: FlyingDot): FlightStop {
  const { key, x, y, radius, opacity } = dot;
  return { key, x, y, radius, opacity, color: dot.tint > 0.5 ? dot.nextColor : dot.color };
}
