import { describe, expect, test } from 'bun:test';
import { Temporal } from '@eatbid/domain';

import {
  earlierPolicies,
  lastDateOf,
  POLICY_EDITIONS,
  policyEdition,
  policyInEffect,
  upcomingPolicies
} from './policy-editions';

const [first, second, ...later] = POLICY_EDITIONS;
if (second === undefined) throw new Error('견줄 방침이 둘 있어야 한다');
const starts = Temporal.PlainDate.from(second.effectiveDate);

describe('방침 목록', () => {
  test('시행일 순서대로 있고 시행일이 겹치지 않는다', () => {
    const dates = POLICY_EDITIONS.map(({ effectiveDate }) => effectiveDate);
    expect(dates).toEqual([...new Set(dates)].toSorted());
  });

  test('새 방침은 시행 7일 전까지 알린다', () => {
    for (const { announcedDate, effectiveDate } of [second, ...later]) {
      const noticeDays =
        announcedDate === null
          ? 0
          : Temporal.PlainDate.from(announcedDate).until(effectiveDate).days;
      expect([effectiveDate, noticeDays >= 7]).toEqual([effectiveDate, true]);
    }
  });
});

describe('그날 시행 중인 방침', () => {
  test('시행 전날까지는 앞 방침이 시행 중이고 새 방침을 알린다', () => {
    const dayBefore = starts.subtract({ days: 1 });
    expect(policyInEffect(dayBefore)).toBe(first);
    expect(upcomingPolicies(dayBefore)[0]).toBe(second);
  });

  test('시행일부터는 새 방침이 시행 중이고 더는 그 방침을 알리지 않는다', () => {
    expect(policyInEffect(starts)).toBe(second);
    expect(upcomingPolicies(starts)).not.toContain(second);
  });

  test('시행을 기다리는 방침이 둘이면 먼저 시행할 것부터 모두 알린다', () => {
    const next = { ...second, effectiveDate: starts.add({ days: 3 }).toString() };
    const editions = [first, second, next];
    expect(upcomingPolicies(starts.subtract({ days: 1 }), editions)).toEqual([second, next]);
    expect(upcomingPolicies(starts, editions)).toEqual([next]);
  });

  test('첫 시행일보다 이른 날에도 첫 방침을 보인다', () => {
    expect(policyInEffect(Temporal.PlainDate.from('2026-01-01'))).toBe(first);
  });
});

describe('방침 하나', () => {
  test('시행일로 찾고 없는 날짜에는 답하지 않는다', () => {
    expect(policyEdition(first.effectiveDate)).toBe(first);
    expect(policyEdition('2026-12-11')).toBeUndefined();
  });

  test('앞 방침은 다음 방침의 시행 전날에 끝나고 마지막 방침은 끝나는 날이 없다', () => {
    expect(lastDateOf(first)?.toString()).toBe(starts.subtract({ days: 1 }).toString());
    expect(lastDateOf(POLICY_EDITIONS.at(-1) ?? first)).toBeNull();
  });

  test('이전 방침은 최근 것부터 나온다', () => {
    expect(earlierPolicies(first)).toEqual([]);
    expect(earlierPolicies(second)).toEqual([first]);
  });
});
