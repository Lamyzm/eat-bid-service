/** @module 책임: 하한미달한 값이 하한선보다 얼마나 아래였는지를 업체 상세의 표와 그림 도움말이 같은 글로 말하게 한다. */
import { gapBetween, TINY_GAP, withoutSign } from '@/shared/lib/value-gap';

/** `하한보다 0.273%p 아래`다. 적힌 글은 하한과 같지만 다른 값이면 `하한미달, 차이 0.001%p 미만`이다. */
export function belowFloorText(rate: string, floor: string): string {
  const gap = withoutSign(gapBetween(rate, floor));
  return gap === TINY_GAP ? `하한미달, 차이 ${gap}` : `하한보다 ${gap} 아래`;
}
