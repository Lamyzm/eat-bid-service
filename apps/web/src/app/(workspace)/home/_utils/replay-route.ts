/** @module 책임: 결과가 나온 내 공고를 처음부터 다시 보는 주소를 정한다. 앞뒤로 넘길 공고도 그날 내가 넣은 공고다(PDR-0040 결정 2). */
import { buildOpeningsRoute, type OpeningsRoute } from '@/routing/openings';
import { kstDayOf } from '@/shared/lib/kst-text';

import type { NoticeResult, OpenedNotice } from './notices';

/** 낙찰이 정해진 결과다. 그 밖의 결과는 다시 볼 장면이 없거나 아직 모른다. */
const DECIDED: ReadonlySet<NoticeResult> = new Set(['won', 'above-floor', 'below-floor']);

export function replayRouteOf({
  auctionId,
  openedAt,
  result
}: Pick<OpenedNotice, 'auctionId' | 'openedAt' | 'result'>): OpeningsRoute | null {
  if (!DECIDED.has(result)) return null;
  // 내 공고는 여러 시도에 있을 수 있고 많지 않다. 전국에서 연다.
  return buildOpeningsRoute({
    day: kstDayOf(openedAt),
    area: 'all',
    who: 'mine',
    replay: auctionId,
    play: true
  });
}
