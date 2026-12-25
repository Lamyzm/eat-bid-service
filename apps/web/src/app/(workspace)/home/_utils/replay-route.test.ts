import { describe, expect, test } from 'bun:test';

import { RESULT_ORDER } from './notices';
import { replayRouteOf } from './replay-route';

// UTC로는 하루 전이다.
const NOTICE = { auctionId: '8101', openedAt: '2026-12-15T23:30:00Z' };

describe('내 결과의 다시 보기 주소', () => {
  test('개찰한 날(한국 시각)의 내 공고 사이에서 처음부터 재생한다', () => {
    expect(replayRouteOf({ ...NOTICE, result: 'won' })).toBe(
      '/openings?day=2026-12-16&area=all&who=mine&auction=8101&play=1'
    );
  });

  test('낙찰이 정해진 결과에만 주소가 있다', () => {
    expect(RESULT_ORDER.filter((result) => replayRouteOf({ ...NOTICE, result }) !== null)).toEqual([
      'won',
      'above-floor',
      'below-floor'
    ]);
  });
});
