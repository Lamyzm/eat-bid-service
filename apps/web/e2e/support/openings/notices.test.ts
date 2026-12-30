import { describe, expect, test } from 'bun:test';

import { noticesOn, plannedDays } from './notices';

const MINE = Array.from({ length: 10 }, (_, index) => ({
  businessId: String(index + 1),
  supplierPartyId: String(8_001 + index),
  name: `업체 ${index + 1}`
}));

describe('전국 개찰 시험 자료', () => {
  test('사업장이 없는 계정과 열 곳인 계정이 같은 공고 번호에서 같은 학교와 금액을 본다', () => {
    // 공고 상세는 계정 없이 읽는다. 둘이 어긋나면 목록에서 누른 학교와 다른 이름이 상세에 나온다.
    const facts = (mine: typeof MINE) =>
      plannedDays('2026-12-31').flatMap((planned) =>
        noticesOn(planned, mine).map(({ auctionId, title, base, floorRate, state }) => ({
          auctionId,
          title,
          base,
          floorRate,
          state
        }))
      );
    const alone = facts([]);
    expect(alone.length).toBeGreaterThan(1_000);
    expect(facts(MINE.slice(0, 1))).toEqual(alone);
    expect(facts(MINE)).toEqual(alone);
  });
});
