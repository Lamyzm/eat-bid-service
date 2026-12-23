import { describe, expect, test } from 'bun:test';

import { groupWire } from '@/app/(workspace)/home/__fixtures__/national';

import { listToDraw, seenAll, settleSeen, splitHeld } from './held-groups';

const first = groupWire('results', '2026-11-23T01:30:00Z', 7);
const older = groupWire('notices', '2026-11-23T01:10:00Z', 31);
const newNotices = groupWire('notices', '2026-11-23T01:40:00Z', 12);
/** 01:35에 계산을 시작해 01:40 새 공고보다 늦게 끝난 결과다. */
const slowResults = groupWire('results', '2026-11-23T01:35:00Z', 85);
const seen = seenAll([first, older]);

describe('읽는 동안 들어온 묶음', () => {
  test('새 묶음은 끼우지 않고 건수만 더한다', () => {
    const groups = [newNotices, slowResults, first, older];
    expect(splitHeld(groups, seen)).toEqual({ shown: [first, older], waiting: 97 });
    expect(settleSeen(groups, seen, true)).toBe(seen);
  });

  test('이미 보인 묶음보다 이른 시각으로 늦게 온 묶음도 보던 줄 사이에 끼우지 않는다', () => {
    const watched = seenAll([newNotices, first, older]);
    const groups = [newNotices, slowResults, first, older];
    expect(splitHeld(groups, watched)).toEqual({ shown: [newNotices, first, older], waiting: 85 });
    expect(settleSeen(groups, watched, true)).toBe(watched);
  });

  test('다 읽으면 기다리던 묶음이 보이고 몇 건이 붙었는지 안다', () => {
    const groups = [newNotices, first, older];
    const settled = settleSeen(groups, seen, false);
    expect(settled.added).toBe(12);
    expect(splitHeld(groups, settled)).toEqual({ shown: groups, waiting: 0 });
    expect(settleSeen(groups, settled, false)).toBe(settled);
  });

  test('더 이른 소식을 이어 받으면 읽는 중에도 바로 보이고, 새로 들어온 소식으로 세지 않는다', () => {
    const watched = seenAll([first], 7);
    const groups = [newNotices, first, older];
    const settled = settleSeen(groups, watched, true);
    expect(settled.added).toBe(0);
    expect(splitHeld(groups, settled)).toEqual({ shown: [first, older], waiting: 12 });
  });

  test('목록의 날이 바뀌면 읽는 동안에는 보던 목록을 그리고, 다 읽었거나 보던 목록이 비었으면 새 목록을 그린다', () => {
    const past = { listedDay: '2026-11-22', groups: [first] };
    const today = { listedDay: '2026-11-23', groups: [newNotices] };
    expect(listToDraw(today, past, true)).toBe(past);
    expect(listToDraw(today, past, false)).toBe(today);
    expect(listToDraw(today, { ...past, groups: [] }, true)).toEqual(today);
    expect(listToDraw({ ...past, groups: [newNotices, first] }, past, true).groups).toHaveLength(2);
  });

  test('보던 묶음이 하나도 없는 목록을 그리면 모두 새로 들어온 소식으로 센다', () => {
    for (const before of [seenAll([]), seen]) {
      const settled = settleSeen([newNotices, slowResults], before, true);
      expect(settled.added).toBe(97);
      expect(splitHeld([newNotices, slowResults], settled).waiting).toBe(0);
    }
  });
});
