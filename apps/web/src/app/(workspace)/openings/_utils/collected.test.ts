import type { IntakeStatusV1Response } from '@/api/intake';
import { describe, expect, test } from 'bun:test';

import { collectedText, isDayUnread } from './collected';

/** 2026-12-24(목) 10:42 KST다. */
const AS_OF = '2026-12-24T01:42:00Z';
const TODAY = '2026-12-24';
const on = { day: TODAY, today: TODAY };

function marks(
  resultsThrough: string | null | undefined,
  state: IntakeStatusV1Response['results']['state'] = 'fresh'
): IntakeStatusV1Response {
  const lane = { state, lastPublishedAt: null, runningSince: null };
  return {
    notices: lane,
    results: lane,
    visible: {
      openAuctionBuildId: '1',
      roundSummaryBuildId: '2',
      noticesThrough: AS_OF,
      resultsThrough
    },
    asOf: AS_OF
  };
}

describe('마지막 수집 시각', () => {
  test('오늘 수집했으면 시각만, 그 전이면 날을 함께 쓴다', () => {
    expect(collectedText(marks('2026-12-24T01:30:00Z'), on)).toBe('마지막 수집 10:30');
    expect(collectedText(marks('2026-12-23T09:30:00Z'), on)).toBe('마지막 수집 어제 18:30');
    expect(collectedText(marks('2026-12-21T09:30:00Z'), on)).toBe('마지막 수집 지난 월요일 18:30');
  });

  test('지난 날을 보거나 시각을 모르면 쓰지 않는다', () => {
    const past = { day: '2026-12-23', today: TODAY };
    expect(collectedText(marks('2026-12-24T01:30:00Z'), past)).toBeNull();
    expect(collectedText(marks(null), on)).toBeNull();
    expect(collectedText(null, on)).toBeNull();
  });
});

describe('그날의 결과를 읽지 못한 상태', () => {
  test('반영한 지 90분이 넘었거나 서버가 늦다고 하면 오늘은 읽지 못한 날이다', () => {
    expect(isDayUnread(marks('2026-12-24T01:30:00Z'), TODAY)).toBe(false);
    expect(isDayUnread(marks('2026-12-23T09:30:00Z'), TODAY)).toBe(true);
    expect(isDayUnread(marks('2026-12-24T01:30:00Z', 'late'), TODAY)).toBe(true);
    expect(isDayUnread(marks(null), TODAY)).toBe(true);
  });

  test('그날이 지난 뒤에 수집했으면 지금 밀려 있어도 읽은 날이다', () => {
    const stopped = marks('2026-12-23T09:30:00Z');
    expect(isDayUnread(stopped, '2026-12-23')).toBe(true);
    expect(isDayUnread(stopped, '2026-12-22')).toBe(false);
  });

  test('표지를 읽지 못했으면 늦었다고 지어내지 않는다', () => {
    expect(isDayUnread(null, TODAY)).toBe(false);
  });
});
