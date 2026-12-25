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

const shared = (at: string) => [{ noun: null, at }];

describe('읽지 못한 갈래의 마지막 수집', () => {
  test('공고와 결과를 같은 때까지 수집했으면 갈래 이름 없이 한 번만 말한다', () => {
    const both = marks(YESTERDAY_1830, '2026-11-22T09:30:41Z');
    expect(lastCollected(both, ['notices', 'results'])).toEqual(shared('어제 18:30'));
    expect(lastCollected(both, ['results'])).toEqual(shared('어제 18:30'));
  });

  test('두 갈래를 다 읽지 못했고 멈춘 때가 다르면 갈래마다 제 시각을 말한다', () => {
    const apart = marks('2026-11-22T09:05:00Z', YESTERDAY_1830);
    expect(lastCollected(apart, ['notices', 'results'])).toEqual([
      { noun: '공고', at: '어제 18:05' },
      { noun: '결과', at: '어제 18:30' }
    ]);
  });

  test('한쪽만 어제 멈췄으면 오늘 멈춘 쪽에도 오늘이라고 적어 어제로 읽히지 않게 한다', () => {
    const apart = marks(YESTERDAY_1830, '2026-11-23T10:00:00Z');
    expect(lastCollected(apart, ['notices', 'results'])).toEqual([
      { noun: '공고', at: '어제 18:30' },
      { noun: '결과', at: '오늘 19:00' }
    ]);
  });

  test('한 갈래만 멈췄으면 다른 갈래의 시각이 아니라 그 갈래의 이름과 시각을 말한다', () => {
    expect(lastCollected(marks(YESTERDAY_1830, TODAY_2210), ['notices'])).toEqual([
      { noun: '공고', at: '어제 18:30' }
    ]);
    expect(lastCollected(marks(TODAY_2210, YESTERDAY_1830), ['results'])).toEqual([
      { noun: '결과', at: '어제 18:30' }
    ]);
  });

  test('새 건수를 기다리는 갈래라도 그사이 다시 수집했으면 그 시각을 쓰지 않는다', () => {
    const resumed = marks(YESTERDAY_1830, TODAY_2210);
    expect(lastCollected(resumed, ['notices', 'results'])).toEqual([
      { noun: '공고', at: '어제 18:30' }
    ]);
    expect(lastCollected(resumed, ['results'])).toEqual([]);
  });

  test('시각을 모르는 갈래는 빼고, 남은 시각에는 이름을 붙여 다른 갈래의 것으로 읽히지 않게 한다', () => {
    expect(lastCollected(null, ['results'])).toEqual([]);
    expect(lastCollected(marks(YESTERDAY_1830, YESTERDAY_1830), [])).toEqual([]);
    expect(lastCollected(marks(null, YESTERDAY_1830), ['notices'])).toEqual([]);
    expect(lastCollected(marks(null, YESTERDAY_1830), ['notices', 'results'])).toEqual([
      { noun: '결과', at: '어제 18:30' }
    ]);
  });
});
