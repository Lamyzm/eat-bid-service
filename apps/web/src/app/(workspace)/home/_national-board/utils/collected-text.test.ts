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
  noticesThrough = '2026-11-23T00:10:00Z' as string | null
}: Partial<{
  notices: State;
  results: State;
  noticesEnd: string | null;
  resultsEnd: string | null;
  noticesThrough: string | null;
}> = {}): IntakeStatusV1Response {
  return {
    notices: { state: notices, lastPublishedAt: noticesEnd, runningSince: null },
    results: { state: results, lastPublishedAt: resultsEnd, runningSince: null },
    visible: {
      openAuctionBuildId: '41',
      roundSummaryBuildId: '43',
      noticesThrough,
      resultsThrough: '2026-11-22T09:30:00Z'
    },
    asOf: AS_OF
  };
}

describe('현황판의 수집 글', () => {
  test('두 갈래 가운데 나중에 마친 시각을 쓰고, 오늘이 아니면 날을 앞에 붙인다', () => {
    expect(collectedText(marks())).toEqual({ kind: 'collected', at: '10:40' });
    const yesterday = '2026-11-22T09:30:00Z';
    expect(collectedText(marks({ noticesEnd: null, resultsEnd: yesterday }))).toEqual({
      kind: 'collected',
      at: '어제 18:30'
    });
  });

  test('시각을 모르면 자리만 남긴다', () => {
    expect(collectedText(null)).toEqual({ kind: 'collected', at: '–' });
    expect(collectedText(marks({ noticesEnd: null, resultsEnd: null }))).toEqual({
      kind: 'collected',
      at: '–'
    });
  });

  test('늦은 갈래의 이름과 반영한 시각을 말한다', () => {
    expect(collectedText(marks({ notices: 'late' }))).toEqual({
      kind: 'late',
      sentence: '수집이 늦어 09:10 뒤 공고는 아직 없어요'
    });
    expect(collectedText(marks({ results: 'late' }))).toEqual({
      kind: 'late',
      sentence: '수집이 늦어 어제 18:30 뒤 결과는 아직 없어요'
    });
    expect(collectedText(marks({ notices: 'late', results: 'late' }))).toEqual({
      kind: 'late',
      sentence: '수집이 늦어 어제 18:30 뒤 공고와 결과는 아직 없어요'
    });
  });

  test('반영한 시각을 모르면 시각 없이 말한다', () => {
    expect(collectedText(marks({ notices: 'late', noticesThrough: null }))).toEqual({
      kind: 'late',
      sentence: '수집이 늦어 새 공고가 아직 반영되지 않았어요'
    });
  });
});
