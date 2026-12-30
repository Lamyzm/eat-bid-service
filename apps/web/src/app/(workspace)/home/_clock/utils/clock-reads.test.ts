import { describe, expect, test } from 'bun:test';

import { homeResponse } from '@/app/(workspace)/home/__fixtures__/home';
import { takesOver, type ClockReads } from './clock-reads';
import type { DayReads } from './day-count';

const PICKED: readonly string[] = [];
const built = (notices: string) => ({ asOf: '2026-11-23T01:42:00Z', builds: { notices } });

/** 요약과 목록이 나온 공고 build를 따로 준다. 목록을 주지 않으면 요약만 읽은 날이다. */
const day = (summaryBuild: string, listBuild?: string): DayReads => ({
  ahead: {
    summary: { day: '2026-11-23', closingHours: [], floor88Count: 0 },
    nextDay: null,
    built: built(summaryBuild)
  },
  listed:
    listBuild === undefined
      ? null
      : { notices: [], isComplete: true, entered: null, states: null, built: built(listBuild) }
});

const reads = (over: Partial<ClockReads> = {}): ClockReads => ({
  home: homeResponse(),
  picked: PICKED,
  today: day('41', '41'),
  next: null,
  ...over
});

describe('새로 읽은 벌이 보이는 벌을 대신할 때', () => {
  test('요약만 새로 왔거나 목록만 새로 왔으면 앞 벌을 지키고, 둘 다 새것이면 바꾼다', () => {
    expect(takesOver(reads({ today: day('42', '41') }), reads())).toBe(false);
    expect(takesOver(reads({ today: day('41', '42') }), reads())).toBe(false);
    expect(takesOver(reads({ today: day('42', '42') }), reads())).toBe(true);
  });

  test('다음 마감일도 요약과 목록이 같은 때의 것이어야 바꾼다. 요약만 읽는 날은 견줄 것이 없다', () => {
    expect(takesOver(reads({ next: day('42', '41') }), reads())).toBe(false);
    expect(takesOver(reads({ next: day('42') }), reads())).toBe(true);
  });

  test('사업장이나 날이 바뀌었으면 요약과 목록의 때가 달라도 바로 바꾼다', () => {
    const apart = { today: day('42', '41') };
    expect(takesOver(reads({ ...apart, picked: ['1'] }), reads())).toBe(true);
    const tomorrow = { ...homeResponse(), today: '2026-11-24' };
    expect(takesOver(reads({ ...apart, home: tomorrow }), reads())).toBe(true);
  });
});
