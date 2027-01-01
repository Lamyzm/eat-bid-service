/** @module 책임: 하한 위인 값 아래에 하한과의 차이를 작은 글로 적는다. 하한미달인지는 서버가 정한 것을 부르는 쪽이 먼저 가린다(PDR-0034). 표의 좁은 칸이라 단위(%p)는 뺀다. */
import { gapBetween, TINY_GAP } from '@/shared/lib/value-gap';

/** 하한을 모르면 null이다. */
export function aboveFloorText(rate: string, floor: string | null): string | null {
  if (floor === null) return null;
  const gap = gapBetween(rate, floor);
  return `하한 ${gap === TINY_GAP ? '+0.001 미만' : gap.replace('%p', '')}`;
}
