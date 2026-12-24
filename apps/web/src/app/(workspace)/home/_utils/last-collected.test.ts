import { describe, expect, test } from 'bun:test';

import type { IntakeStatusV1Response } from '@/api/intake';

import { lastCollected } from './last-collected';

/** 2026-11-23(월) 23:10 KST다. */
const AS_OF = '2026-11-23T14:10:00Z';
const YESTERDAY_1830 = '2026-11-22T09:30:00Z';
const TODAY_2210 = '2026-11-23T13:10:00Z';

function marks(
  noticesThrough: string | null,
  resultsThrough: string | null
): IntakeStatusV1Response {
  const lane = { state: 'fresh', lastPublishedAt: TODAY_2210, runningSince: null } as const;
  return {
    notices: lane,
    results: lane,
    visible: {
      openAuctionBuildId: '41',
      roundSummaryBuildId: '43',
      noticesThrough,
      resultsThrough
    },
    asOf: AS_OF
  };
}

describe('읽지 못한 갈래의 마지막 수집', () => {
  test('두 갈래를 다 읽지 못했으면 나중에 수집한 시각을 갈래 이름 없이 말한다', () => {
    expect(lastCollected(marks(YESTERDAY_1830, YESTERDAY_1830), ['notices', 'results'])).toEqual({
      noun: null,
      at: '어제 18:30'
    });
    expect(lastCollected(marks(TODAY_2210, YESTERDAY_1830), ['notices', 'results'])).toEqual({
      noun: null,
      at: '22:10'
    });
  });

  test('한 갈래만 멈췄으면 다른 갈래의 시각이 아니라 그 갈래의 이름과 시각을 말한다', () => {
    expect(lastCollected(marks(TODAY_2210, YESTERDAY_1830), ['results'])).toEqual({
      noun: '결과',
      at: '어제 18:30'
    });
    expect(lastCollected(marks(YESTERDAY_1830, TODAY_2210), ['notices'])).toEqual({
      noun: '공고',
      at: '어제 18:30'
    });
  });

  test('한 갈래만 물어도 두 갈래의 시각이 같은 글이면 갈래 이름을 붙이지 않는다', () => {
    expect(lastCollected(marks('2026-11-22T09:30:41Z', YESTERDAY_1830), ['results'])).toEqual({
      noun: null,
      at: '어제 18:30'
    });
  });

  test('시각을 모르거나 물은 갈래가 없으면 말하지 않는다', () => {
    expect(lastCollected(null, ['results'])).toBeNull();
    expect(lastCollected(marks(TODAY_2210, null), ['results'])).toBeNull();
    expect(lastCollected(marks(TODAY_2210, YESTERDAY_1830), [])).toBeNull();
  });
});
