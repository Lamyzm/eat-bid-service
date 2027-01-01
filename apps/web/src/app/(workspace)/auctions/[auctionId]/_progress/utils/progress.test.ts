import { describe, expect, test } from 'bun:test';

import { instantMilliseconds } from '@/shared/lib/instant-clock';

import { durationParts, leadLines, presentFailed, presentProgress } from './progress';

const at = instantMilliseconds;
const TIMES = {
  deadlineAt: '2026-12-24T01:00:00Z',
  openedAt: '2026-12-24T02:00:00Z',
  rosterExpectedAt: '2026-12-24T02:20:00Z'
};
const failedAt = (instant: string, hasRebid: boolean) =>
  presentFailed({ now: at(instant), openedAt: TIMES.openedAt, hasRebid });
const openedNote = (yearBasis: string | undefined) =>
  presentFailed({
    now: at('2027-12-31T02:00:00Z'),
    openedAt: TIMES.openedAt,
    yearBasis,
    hasRebid: false
  }).steps[0]?.note;
const progressAt = (instant: string) => presentProgress({ ...TIMES, now: at(instant) });

describe('개찰 단계', () => {
  test('남은 시간은 올려 말해, 마감 30초 전에도 1분이 남았다고 한다', () => {
    const progress = progressAt('2026-12-24T00:59:30Z');
    expect(progress.title).toBe('마감까지');
    expect(progress.main).toEqual({ kind: 'duration', parts: [{ amount: 1, unit: '분' }] });
  });

  test('마감과 개찰 시각이 되는 순간 다음 단계로 넘어간다', () => {
    expect(progressAt('2026-12-24T01:00:00Z').title).toBe('개찰까지');
    expect(progressAt('2026-12-24T02:00:00Z').title).toBe('개찰한 지');
    expect(progressAt('2026-12-24T02:00:00Z').steps.map(({ state }) => state)).toEqual([
      'done',
      'now',
      'next'
    ]);
  });

  test('값을 넣을 수 있는 때는 마감 전까지다', () => {
    expect(progressAt('2026-12-24T00:59:59Z').biddable).toBe(true);
    expect(progressAt('2026-12-24T01:00:00Z').biddable).toBe(false);
    expect(progressAt('2026-12-24T02:00:00Z').biddable).toBe(false);
    const unknown = { ...TIMES, deadlineAt: null };
    expect(presentProgress({ ...unknown, now: at('2026-12-24T01:30:00Z') }).biddable).toBe(true);
    expect(presentProgress({ ...unknown, now: at('2026-12-24T02:00:00Z') }).biddable).toBe(false);
  });

  test('오늘이 아닌 시각에는 날짜를 붙인다', () => {
    const notes = progressAt('2026-12-23T14:59:00Z').steps.map(({ note }) => note);
    expect(notes[0]).toContain('12월 24일');
    expect(progressAt('2026-12-23T15:00:00Z').steps[0]?.note).toBe('10:00 마감');
  });

  test('개찰 시각이 없으면 시간을 짐작하지 않는다', () => {
    const progress = presentProgress({
      now: at('2026-12-24T00:00:00Z'),
      deadlineAt: null,
      openedAt: null,
      rosterExpectedAt: null
    });
    expect(progress.main).toEqual({ kind: 'word', text: '시각 모름' });
  });

  test('긴 시간은 큰 단위 둘까지만 말하고 0인 단위는 뺀다', () => {
    expect(durationParts(3 * 1440 + 5 * 60 + 7)).toEqual([
      { amount: 3, unit: '일' },
      { amount: 5, unit: '시간' }
    ]);
    expect(durationParts(120)).toEqual([{ amount: 2, unit: '시간' }]);
  });

  test('해가 바뀐 뒤에 연 유찰 공고는 개찰일에 해를 붙인다', () => {
    expect(openedNote('2027-12-31T02:00:00Z')).toBe('26년 12월 24일 11:00');
    expect(openedNote(TIMES.openedAt)).toBe('12월 24일 11:00');
  });

  test('재공고를 찾지 못한 유찰에는 재공고 단계가 없다', () => {
    const names = (hasRebid: boolean) =>
      failedAt(TIMES.openedAt, hasRebid).steps.map(({ name }) => name);
    expect(names(false)).toEqual(['개찰', '유찰']);
    expect(names(true)).toEqual(['개찰', '유찰', '재공고']);
  });

  test('시간 아래 줄은 예상 참여 업체 수와 명단을 볼 수 있는 때다', () => {
    const progress = progressAt('2026-12-24T00:42:00Z');
    const lines = (input: { crowd: number | null; isMany: boolean }) =>
      leadLines({ progress, bidderCount: null, ...input });
    expect(lines({ crowd: 27, isMany: true })).toEqual([
      '예상 참여 업체 수 27곳',
      '명단 공개 보통 11:20 이후'
    ]);
    expect(lines({ crowd: 27, isMany: false })).toEqual(['예상 참여 업체 수 27곳']);
    expect(lines({ crowd: null, isMany: false })).toEqual([]);
  });

  test('유찰은 개찰한 날과 참여 업체 수를 말하고, 아무도 넣지 않았으면 수를 뺀다', () => {
    const lines = (bidderCount: number) =>
      leadLines({
        progress: failedAt('2026-12-25T02:00:00Z', false),
        crowd: null,
        bidderCount,
        isMany: true
      });
    expect(lines(1)).toEqual(['12월 24일 11:00 개찰', '참여 업체 수 1곳']);
    expect(lines(0)).toEqual(['12월 24일 11:00 개찰']);
  });
});
