import { describe, expect, test } from 'bun:test';

import type { IntakeStatusV1Response } from '@/api/intake';

import { lateReach, unreadMark } from './intake';

const marks = (state: 'on-time' | 'late', resultsThrough: string | null) =>
  ({
    asOf: '2026-12-23T02:24:00Z',
    results: { state },
    visible: { resultsThrough, roundSummaryBuildId: '41' }
  }) as unknown as IntakeStatusV1Response;

const read = (roundSummaryBuildId: string | null, asOf = '2026-12-23T02:00:00Z') => ({
  roundSummaryBuildId,
  asOf
});

describe('결과 수집 표지', () => {
  test('제때 모으고 있거나 표지를 못 읽었으면 말하지 않는다', () => {
    expect(lateReach(marks('on-time', '2026-12-23T01:00:00Z'))).toBeNull();
    expect(lateReach(null)).toBeNull();
  });

  test('늦으면 마지막 수집 시각을 말하고, 오늘이 아니면 날짜를 붙인다', () => {
    expect(lateReach(marks('late', '2026-12-23T01:05:00Z'))?.reach).toBe('마지막 수집 10:05');
    expect(lateReach(marks('late', '2026-12-21T09:00:00Z'))?.reach).toBe(
      '마지막 수집 12월 21일 18:00'
    );
    expect(lateReach(marks('late', null))).toEqual({ reach: null });
  });

  test('더 새 build면 다시 읽는다', () => {
    expect(unreadMark(read('40'), marks('on-time', null))).not.toBeNull();
    expect(unreadMark(read(null), marks('on-time', null))).not.toBeNull();
    expect(unreadMark(read('41'), marks('on-time', null))).toBeNull();
    expect(unreadMark(read('100'), marks('on-time', null))).toBeNull();
  });

  test('build가 같아도 답을 읽은 뒤에 끝난 수집이 있으면 다시 읽는다', () => {
    expect(unreadMark(read('41'), marks('on-time', '2026-12-23T02:00:00.5Z'))).not.toBeNull();
    expect(unreadMark(read('41'), marks('on-time', '2026-12-23T02:00:00Z'))).toBeNull();
    expect(unreadMark(read('41'), marks('on-time', '2026-12-23T01:59:00Z'))).toBeNull();
  });

  test('같은 build와 같은 수집 시각이면 같은 글이라 한 번만 읽고, 수집이 더 끝나면 글이 달라진다', () => {
    const at = (through: string) => unreadMark(read('40'), marks('on-time', through));
    expect(at('2026-12-23T02:10:00Z')).toBe(at('2026-12-23T02:10:00Z'));
    expect(at('2026-12-23T02:10:00Z')).not.toBe(at('2026-12-23T02:20:00Z'));
  });
});
