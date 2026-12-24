import { describe, expect, test } from 'bun:test';

import type { IntakeStatusV1Response } from '@/api/intake';

import { collectedText } from './collected-text';

/** 2026-11-23(월) 10:42 KST다. */
const AS_OF = '2026-11-23T01:42:00Z';

type State = IntakeStatusV1Response['results']['state'];

function marks({
  notices = 'fresh',
  results = 'fresh',
  noticesEnd = '2026-11-23T01:40:00Z' as string | null,
  resultsEnd = '2026-11-23T01:21:00Z' as string | null,
  noticesThrough = '2026-11-23T00:10:00Z' as string | null,
  resultsThrough = '2026-11-22T09:30:00Z' as string | null
}: Partial<{
  notices: State;
  results: State;
  noticesEnd: string | null;
  resultsEnd: string | null;
  noticesThrough: string | null;
  resultsThrough: string | null;
}> = {}): IntakeStatusV1Response {
  return {
    notices: { state: notices, lastPublishedAt: noticesEnd, runningSince: null },
    results: { state: results, lastPublishedAt: resultsEnd, runningSince: null },
    visible: {
      openAuctionBuildId: '41',
      roundSummaryBuildId: '43',
      noticesThrough,
      resultsThrough
    },
    asOf: AS_OF
  };
}

/** 두 갈래를 모두 90분 안에 반영했다. */
const CAUGHT_UP = {
  noticesThrough: '2026-11-23T01:39:00Z',
  resultsThrough: '2026-11-23T01:21:00Z'
} as const;

const collected = (at: string, noun: '공고' | '결과' | null = null) =>
  ({ kind: 'collected', times: [{ noun, at }] }) as const;
const late = (sentence: string) => ({ kind: 'late', sentence }) as const;

describe('현황판의 수집 글', () => {
  test('두 갈래를 제때 반영했으면 나중에 마친 시각을 쓴다', () => {
    expect(collectedText(marks(CAUGHT_UP))).toEqual(collected('10:40'));
    expect(collectedText(marks({ ...CAUGHT_UP, noticesEnd: null }))).toEqual(collected('10:21'));
  });

  test('늦음 표지가 없어도 한 갈래를 읽지 못했으면 다른 갈래가 아니라 그 갈래의 시각을 쓴다', () => {
    expect(collectedText(marks({ ...CAUGHT_UP, noticesThrough: '2026-11-20T09:30:00Z' }))).toEqual(
      collected('지난 금요일 18:30', '공고')
    );
    expect(collectedText(marks({ ...CAUGHT_UP, resultsThrough: '2026-11-22T09:30:00Z' }))).toEqual(
      collected('어제 18:30', '결과')
    );
  });

  test('늦음 표지가 없어도 두 갈래를 다 읽지 못했고 멈춘 때가 다르면 갈래마다 제 시각을 쓴다', () => {
    const stopped = { noticesThrough: '2026-11-22T09:05:00Z' };
    expect(collectedText(marks(stopped))).toEqual({
      kind: 'collected',
      times: [
        { noun: '공고', at: '어제 18:05' },
        { noun: '결과', at: '어제 18:30' }
      ]
    });
  });

  test('시각을 모르면 자리만 남기고, 한 갈래만 모르면 그 갈래의 이름을 붙인다', () => {
    expect(collectedText(null)).toEqual(collected('–'));
    expect(collectedText(marks({ ...CAUGHT_UP, noticesEnd: null, resultsEnd: null }))).toEqual(
      collected('–')
    );
    expect(collectedText(marks({ noticesThrough: null, resultsThrough: null }))).toEqual(
      collected('–')
    );
    expect(collectedText(marks({ ...CAUGHT_UP, noticesThrough: null }))).toEqual(
      collected('–', '공고')
    );
  });

  test('늦은 갈래의 이름과 반영한 시각을 말한다', () => {
    expect(collectedText(marks({ notices: 'late' }))).toEqual(
      late('수집이 늦어 공고는 09:10까지만 반영했어요')
    );
    expect(collectedText(marks({ results: 'late' }))).toEqual(
      late('수집이 늦어 결과는 어제 18:30까지만 반영했어요')
    );
  });

  test('두 갈래가 다 늦으면 갈래마다 반영한 시각을 말하고, 시각이 같으면 한 번만 쓴다', () => {
    const both = { notices: 'late', results: 'late' } as const;
    expect(collectedText(marks(both))).toEqual(
      late('수집이 늦어 공고는 오늘 09:10, 결과는 어제 18:30까지만 반영했어요')
    );
    expect(collectedText(marks({ ...both, resultsThrough: '2026-11-22T23:30:00Z' }))).toEqual(
      late('수집이 늦어 공고는 09:10, 결과는 08:30까지만 반영했어요')
    );
    expect(collectedText(marks({ ...both, resultsThrough: '2026-11-23T00:10:42Z' }))).toEqual(
      late('수집이 늦어 공고와 결과는 09:10까지만 반영했어요')
    );
  });

  test('반영한 시각을 모르는 갈래가 있으면 그 갈래만 시각 없이 말한다', () => {
    expect(
      collectedText(marks({ notices: 'late', results: 'late', resultsThrough: null }))
    ).toEqual(late('수집이 늦어 새 결과가 아직 반영되지 않았어요'));
    expect(collectedText(marks({ notices: 'late', noticesThrough: null }))).toEqual(
      late('수집이 늦어 새 공고가 아직 반영되지 않았어요')
    );
  });
});
