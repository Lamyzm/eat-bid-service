/**
 * @module 책임: 서버가 답한 시각(`asOf`)에 브라우저에서 흐른 시간을 더해 지금을 낸다. PC 시계가 몇 분 틀려도 남은 시간이 맞고, 같은 답으로 화면을 다시 열어도
 * 흐른 시간이 처음으로 돌아가지 않는다.
 */
import type { ElapsedMilliseconds } from '@eatbid/domain';

import { instantMilliseconds } from '@/shared/lib/instant-clock';

/** 답을 처음 본 순간이다(`performance.now()`). 문서가 사는 동안 남아 있어 다른 화면에 다녀와도 이어서 센다. */
const seenAt = new Map<string, number>();

/** `step`(밀리초)마다 한 번 바뀌는 지금이다. 분만 보이는 칸은 분마다 한 번만 다시 그린다. */
export function serverNow(asOf: string, elapsed: number, step: number): number {
  return floorTo(exactNow(asOf, elapsed), step);
}

/** `serverNow`가 다음에 바뀌기까지 남은 시간이다. 같은 답으로 세는 칸은 같은 순간에 바뀐다. */
export function untilNextStep(asOf: string, elapsed: number, step: number): ElapsedMilliseconds {
  const now = exactNow(asOf, elapsed);
  return (floorTo(now, step) + step - now) as ElapsedMilliseconds;
}

/** 서버가 그린 첫 그림의 지금이다. */
export function serverNowAtFirst(asOf: string, step: number): number {
  return floorTo(instantMilliseconds(asOf), step);
}

function exactNow(asOf: string, elapsed: number): number {
  const first = seenAt.get(asOf) ?? elapsed;
  if (!seenAt.has(asOf)) seenAt.set(asOf, elapsed);
  return instantMilliseconds(asOf) + elapsed - first;
}

function floorTo(milliseconds: number, step: number): number {
  return Math.floor(milliseconds / step) * step;
}
