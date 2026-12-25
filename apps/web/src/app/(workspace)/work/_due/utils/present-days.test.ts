import { describe, expect, test } from 'bun:test';

import { FACETS, TODAY } from '@/app/(workspace)/work/__fixtures__/notices';
import { dueDays, faceDays } from './present-days';
import { dueHours } from './present-hours';

describe('마감 막대(present-days·present-hours)', () => {
  test('공고 없는 주말은 빼고 적어도 엿새를 세운다', () => {
    expect(dueDays(FACETS.closingDays, FACETS.closingDays, TODAY).map(({ date }) => date)).toEqual([
      '오늘',
      '25일',
      '28일',
      '29일',
      '30일',
      '31일'
    ]);
  });

  test('공고가 있는 주말과 먼 날까지 세운다', () => {
    const counts = [
      { day: '2026-12-26', count: 1 },
      { day: '2027-01-05', count: 2 }
    ];
    const days = dueDays(counts, counts, TODAY);
    expect(days.some(({ day }) => day === '2026-12-26')).toBe(true);
    expect(days.at(-1)).toMatchObject({ day: '2027-01-05', count: 2, ratio: 1 });
  });

  test('접힌 칸은 보이는 날끼리만 견준다', () => {
    const far = [...FACETS.closingDays, { day: '2027-01-20', count: 1000 }];
    expect(faceDays(far, far, TODAY).map(({ ratio }) => ratio)).toEqual([0.5, 0, 1, 0, 0, 0]);
  });

  test('조건을 걸어 주말 공고가 사라져도 접힌 칸의 날짜는 그대로다', () => {
    const open = [...FACETS.closingDays, { day: '2026-12-26', count: 1 }];
    const days = (counts: typeof open) => faceDays(counts, open, TODAY).map(({ day }) => day);
    expect(days(open)).toContain('2026-12-26');
    expect(days([])).toEqual(days(open));
  });

  test('시간은 0시부터 23시까지 모두 있다', () => {
    const hours = dueHours(FACETS.closingHours);
    expect(hours).toHaveLength(24);
    expect(hours[10]).toEqual({ hour: 10, count: 8, ratio: 1 });
  });
});
