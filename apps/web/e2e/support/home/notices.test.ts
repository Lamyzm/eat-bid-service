import { describe, expect, test } from 'bun:test';

import { matches } from '../work/filter';
import { RECENT } from '../work/recent';
import { homeBusinesses } from './account';
import { homeNotices } from './notices';
import { HOME_NOW, HOME_TODAY, homeSource, linkedBusinesses } from './source';

const source = (count: number) =>
  homeSource(linkedBusinesses(homeBusinesses(count).businesses), 'usual');

describe('새 홈 시험의 마감 전 공고', () => {
  test('번호가 겹치지 않고 모두 지금보다 뒤에 마감한다', () => {
    const notices = homeNotices('usual', 10, source(10));
    const ids = notices.map(({ wire }) => wire.auctionAttemptId);
    expect(new Set(ids).size).toBe(ids.length);
    expect(notices.every(({ wire }) => wire.closesAt! > HOME_NOW)).toBe(true);
  });

  test('최근 넣은 지역과 품목으로 거르면 사업장이 많을수록 오늘 공고가 많고 한 쪽 안에 든다', () => {
    const today = (count: number) =>
      homeNotices('usual', count, source(count)).filter(
        (notice) => notice.closesOn === HOME_TODAY && matches(notice, RECENT)
      ).length;
    expect(today(1)).toBeGreaterThan(0);
    expect(today(1)).toBeLessThan(today(10));
    expect(today(10)).toBeLessThan(100);
  });

  test('오늘 남은 마감이 없는 장면에는 오늘 공고가 없고 내일 공고가 있다', () => {
    for (const scene of ['tomorrow', 'done'] as const) {
      const days = homeNotices(scene, 3, []).map(({ closesOn }) => closesOn);
      expect(days).not.toContain(HOME_TODAY);
      expect(days).toContain('2026-12-24');
    }
  });
});
