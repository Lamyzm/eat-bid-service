import { describe, expect, test } from 'bun:test';

import { Temporal } from '@eatbid/domain';

import type { PanelTodayFact } from './server-facts';
import { todayNotices } from './today-notices';

const NOW = Temporal.ZonedDateTime.from('2026-12-31T09:42:00+09:00[Asia/Seoul]');
const notice = (over: object = {}) => ({
  auctionId: '7', organizationLabel: '가온중학교', itemLabel: '육류', floorRate: { value: '90.000', unit: 'percentage-points' }, closesAt: '2026-12-31T01:00:00Z', enteredBusinessIds: [], ...over,
});
const answered = (notices: object[], total = notices.length) => ({ kind: 'answered', response: { day: '2026-12-31', total, notices, meta: {} } }) as unknown as PanelTodayFact;

describe('오늘 넣을 공고', () => {
  test('마감 시각과 학교를 쓰고 상태는 넣음, 하한율 88% 순으로 하나만 붙인다', () => {
    const floor88 = { floorRate: { value: '88.000', unit: 'percentage-points' } };
    const shown = todayNotices(answered([notice({ enteredBusinessIds: ['41', '42'], ...floor88 }), notice(floor88), notice({ organizationLabel: null, floorRate: null })], 130), NOW);
    expect(shown).toEqual({
      state: 'known',
      total: 130,
      rows: [
        { auctionId: '7', time: '10:00', school: '가온중학교', status: '넣음 2곳' },
        { auctionId: '7', time: '10:00', school: '가온중학교', status: '하한율 88%' },
        { auctionId: '7', time: '10:00', school: '학교 이름 모름', status: null },
      ],
    });
  });

  test('목록을 받은 뒤 마감한 공고는 줄과 건수에서 뺀다', () => {
    const shown = todayNotices(answered([notice({ closesAt: '2026-12-31T00:42:00Z' }), notice()], 5), NOW);
    expect(shown).toMatchObject({ total: 4, rows: [{ time: '10:00' }] });
  });

  test('묻는 중, 실패, 이 조회가 없는 옛 서버를 가른다', () => {
    expect(todayNotices(undefined, NOW)).toEqual({ state: 'pending' });
    expect(todayNotices({ kind: 'unavailable', referenceId: null }, NOW)).toEqual({ state: 'failed' });
    expect(todayNotices({ kind: 'unsupported' }, NOW)).toBeNull();
  });
});
