import { describe, expect, test } from 'bun:test';

import { kstDateOf } from '../open-auction-rows';
import { matches, type NoticeNarrowing } from './filter';
import { openWorkNotices } from './notices';
import { RECENT } from './recent';

const HALF_HOUR = 30 * 60_000;
const MIDNIGHT = Date.parse('2026-12-25T00:00:00+09:00');

describe('넣을 공고 시험 자료', () => {
  test('하루 어느 시각에 돌려도 칩 시험이 누르는 조건에 공고가 남아 있다', () => {
    const empty: string[] = [];
    for (let at = 0; at < 48; at += 1) {
      const now = MIDNIGHT + at * HALF_HOUR + 60_000;
      const today = kstDateOf(new Date(now).toISOString());
      const notices = openWorkNotices(now);
      const chips: Readonly<Record<string, NoticeNarrowing>> = {
        '88% + 오늘 올라온': { floorRate: '88', announcedOn: today },
        재공고: { changeKind: 'rebid' },
        '오늘 마감': { closesOn: today }
      };
      for (const [name, chip] of Object.entries(chips))
        if (!notices.some((notice) => matches(notice, { ...RECENT, ...chip })))
          empty.push(`${new Date(now).toISOString()} ${name}`);
    }
    expect(empty).toEqual([]);
  }, 60_000);
});
