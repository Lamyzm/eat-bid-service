import { describe, expect, test } from 'bun:test';

import { groupWire } from '@/app/(workspace)/home/__fixtures__/national';

import { newestOf, splitHeld } from './held-groups';

const SEEN = '2026-11-23T01:30:00Z';
const groups = [
  groupWire('notices', '2026-11-23T01:40:00Z', 12),
  groupWire('results', '2026-11-23T01:40:00Z', 5),
  groupWire('results', SEEN, 7),
  groupWire('notices', '2026-11-23T01:10:00Z', 31)
];

describe('읽는 동안 들어온 묶음', () => {
  test('본 시각보다 늦은 묶음은 끼우지 않고 건수만 더한다', () => {
    const { shown, waiting } = splitHeld(groups, SEEN);
    expect(shown.map(({ count }) => count)).toEqual([7, 31]);
    expect(waiting).toBe(17);
  });

  test('빈 목록을 보고 있었으면 잡아 두지 않고 모두 보인다', () => {
    expect(splitHeld(groups, newestOf([]))).toEqual({ shown: groups, waiting: 0 });
  });

  test('목록의 맨 앞 묶음이 가장 늦게 들어온 시각이다', () => {
    expect(newestOf(groups)).toBe('2026-11-23T01:40:00Z');
    expect(splitHeld(groups, newestOf(groups)).waiting).toBe(0);
  });
});
