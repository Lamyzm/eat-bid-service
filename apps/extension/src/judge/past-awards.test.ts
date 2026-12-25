import { describe, expect, test } from 'bun:test';

import { Temporal } from '@eatbid/domain';

import { pastAwards } from './past-awards';
import type { PanelNoticeFact } from './server-facts';

const TODAY = Temporal.PlainDate.from('2026-12-25');
const row = (openedAt: string, winnerName: string | null, rate: string) =>
  ({ auctionId: '1', openedAt, winnerName, value: { rate: { value: rate, unit: 'percentage-points' }, amount: { amount: '1.00', currency: 'KRW' } } });
const answered = (rows: object[] | null) =>
  ({ kind: 'answered', response: { state: 'open', pastAwards: rows === null ? null : { rows } } }) as unknown as PanelNoticeFact;

describe('이 학교 지난 낙찰', () => {
  test('가장 최근 하나를 접힌 칸에, 나머지를 펼친 면에 두고 다른 해는 연도까지 쓴다', () => {
    const shown = pastAwards(answered([row('2026-11-20T02:00:00Z', '라마식품', '88.9120'), row('2025-12-18T02:00:00Z', null, '88.78')]), TODAY);
    expect(shown).toEqual({
      state: 'rows',
      latest: { day: '11-20', winner: '라마식품', percent: '88.912' },
      rest: [{ day: '2025-12-18', winner: '업체 이름 모름', percent: '88.780' }],
    });
  });

  test('묻는 중, 낙찰 없음, 모름을 가른다', () => {
    expect(pastAwards(undefined, TODAY)).toEqual({ state: 'pending' });
    expect(pastAwards(answered([]), TODAY)).toEqual({ state: 'none' });
    expect(pastAwards(answered(null), TODAY)).toBeNull();
    expect(pastAwards({ kind: 'unsupported' }, TODAY)).toBeNull();
    expect(pastAwards({ kind: 'unavailable', referenceId: null }, TODAY)).toBeNull();
  });
});
