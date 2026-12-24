/**
 * @module 책임: 서버가 답한 시각(`asOf`)에 브라우저에서 흐른 시간을 더해 지금을 분 단위로 낸다. PC 시계가 몇 분 틀려도 남은 시간이 맞고, 다른 화면에 다녀와도 흐른
 * 시간이 이어진다.
 */
import { instantMilliseconds } from '@/shared/lib/instant-clock';

export const MINUTE = 60_000;

/** 답을 처음 본 순간이다(`performance.now()`). 문서가 사는 동안 남는다. */
const seenAt = new Map<string, number>();

export function serverNow(asOf: string, elapsed: number): number {
  const first = seenAt.get(asOf) ?? elapsed;
  if (!seenAt.has(asOf)) seenAt.set(asOf, elapsed);
  return instantMilliseconds(asOf) + elapsed - first;
}

export function minuteOf(milliseconds: number): number {
  return Math.floor(milliseconds / MINUTE) * MINUTE;
}
