import { describe, expect, test } from 'bun:test';

import {
  WORK_AS_OF,
  WORK_BUSINESSES,
  WORK_ROWS
} from '@/app/(workspace)/work/__fixtures__/work-board';
import { presentWorkGroups } from '@/app/(workspace)/work/_list/utils/present-work-groups';
import { presentWorkBusinesses } from '@/app/(workspace)/work/_utils/present-work-businesses';
import { presentTodayDue } from './present-today-due';

const groups = presentWorkGroups({
  rows: WORK_ROWS.map((wire) => ({ wire, arrivedAt: null })),
  now: WORK_AS_OF,
  businesses: presentWorkBusinesses(WORK_BUSINESSES, []),
  selectedBusinesses: []
});

describe('오늘 마감 상자(present-today-due)', () => {
  test('오늘 묶음만 세고 내일부터는 숫자에 넣지 않는다', () => {
    const today = presentTodayDue(groups);
    expect(today.count).toBe(5);
    expect(today.bars.map((bar) => bar.time)).toEqual(['9시', '10시']);
  });

  test('막대 높이는 가장 많은 묶음 대비 비율이고 낭독 이름에 시각과 건수가 있다', () => {
    const [nine, ten] = presentTodayDue(groups).bars;
    expect(nine!.ratio).toBe(1);
    expect(ten!.ratio).toBeCloseTo(2 / 3);
    expect(nine!.label).toBe('9시 마감 3건');
    expect(nine!.anchor).toBe('due-today-09:00');
  });

  test('오늘 묶음이 없으면 0건이고 막대가 없다', () => {
    const today = presentTodayDue(groups.filter((group) => !group.key.startsWith('today-')));
    expect(today.count).toBe(0);
    expect(today.bars).toEqual([]);
  });
});
