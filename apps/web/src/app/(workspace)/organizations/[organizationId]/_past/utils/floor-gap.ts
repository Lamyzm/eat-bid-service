/** @module 책임: 하한선에서 값까지 잰 차이를 학교 지난 공고의 표, 그림 도움말, 범례가 같은 글로 적게 한다. */
import { shownGapText } from '@/shared/lib/value-gap';

import { compareDecimal } from '@/app/(workspace)/organizations/[organizationId]/_utils/decimal';
import type { OwnBid } from '@/app/(workspace)/organizations/[organizationId]/_utils/school-view';

/** `+0.595%p`다. 적힌 글은 하한선과 같지만 다른 값이면 `0.001%p 미만`이다. 값이나 하한선을 모르면 null이다. */
export function floorGapText({
  gapPp,
  shownGapPp
}: Pick<OwnBid, 'gapPp' | 'shownGapPp'>): string | null {
  if (gapPp === null || shownGapPp === null) return null;
  return shownGapText(shownGapPp, compareDecimal(gapPp, '0') === 0);
}
