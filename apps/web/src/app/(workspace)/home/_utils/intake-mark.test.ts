import type { IntakeStatusV1Response } from '@/api/intake';
import { describe, expect, test } from 'bun:test';

import {
  buildsApart,
  isAhead,
  isBehind,
  isUnread,
  lateLanes,
  lateReach,
  unreadLanes
} from './intake-mark';

/** 2026-11-23(월) 10:42 KST다. */
const AS_OF = '2026-11-23T01:42:00Z';

function marks(
  state: IntakeStatusV1Response['results']['state'],
  visible: Partial<IntakeStatusV1Response['visible']> = {}
): IntakeStatusV1Response {
  const lane = { state, lastPublishedAt: '2026-11-23T01:39:00Z', runningSince: null };
  return {
    notices: lane,
    results: lane,
    visible: {
      openAuctionBuildId: '41',
      roundSummaryBuildId: '43',
      noticesThrough: '2026-11-23T00:10:00Z',
      resultsThrough: '2026-11-22T23:30:00Z',
      ...visible
    },
    asOf: AS_OF
  };
}

describe('수집 늦음', () => {
  const lateNotices = { lane: 'notices', through: '2026-11-23T00:10:00Z' } as const;
  const lateResults = { lane: 'results', through: '2026-11-22T23:30:00Z' } as const;

  test('서버가 늦다고 한 갈래만 늦고, 갈래마다 자기가 반영한 시각을 갖는다', () => {
    const fresh = marks('fresh');
    const late = marks('late');
    expect(lateLanes(fresh)).toEqual([]);
    expect(lateLanes(marks('collecting'))).toEqual([]);
    expect(lateLanes({ ...fresh, results: late.results })).toEqual([lateResults]);
    expect(lateLanes({ ...fresh, notices: late.notices })).toEqual([lateNotices]);
    expect(lateLanes(late)).toEqual([lateNotices, lateResults]);
  });

  test('서버가 늦다고 하지 않아도 반영한 지 90분이 넘은 갈래는 읽지 못한 것으로 본다', () => {
    const at = (noticesThrough: string | null, resultsThrough: string | null) =>
      unreadLanes(marks('fresh', { noticesThrough, resultsThrough }));
    expect(at('2026-11-23T00:12:00Z', '2026-11-23T00:12:00Z')).toEqual([]);
    expect(at('2026-11-23T00:11:59Z', '2026-11-23T01:40:00Z')).toEqual(['notices']);
    expect(at('2026-11-23T01:40:00Z', '2026-11-22T12:00:00Z')).toEqual(['results']);
    expect(at('2026-11-23T01:40:00Z', null)).toEqual(['results']);
  });

  test('다시 시작해 수집하는 동안에도 밀린 소식을 반영하기 전이면 읽지 못한 것으로 본다', () => {
    const restarted = marks('collecting', { noticesThrough: '2026-11-22T09:30:00Z' });
    expect(unreadLanes(restarted)).toEqual(['notices', 'results']);
    const caughtUp = {
      noticesThrough: '2026-11-23T01:41:00Z',
      resultsThrough: '2026-11-23T01:41:00Z'
    };
    expect(unreadLanes(marks('collecting', caughtUp))).toEqual([]);
  });

  test('자정이 지난 직후에도 방금까지 반영했으면 0건이라고 말할 수 있다', () => {
    const through = '2026-11-22T14:55:00Z';
    const midnight = marks('fresh', { noticesThrough: through, resultsThrough: through });
    expect(unreadLanes({ ...midnight, asOf: '2026-11-22T15:01:00Z' })).toEqual([]);
  });

  test('서버가 늦다고 한 갈래는 반영한 시각과 상관없이 읽지 못한 것으로 보고, 표지나 시각을 모르면 그렇게 보지 않는다', () => {
    const recent = { noticesThrough: AS_OF, resultsThrough: AS_OF };
    expect(unreadLanes(marks('late', recent))).toEqual(['notices', 'results']);
    expect(unreadLanes(null)).toEqual([]);
    expect(
      unreadLanes(marks('fresh', { noticesThrough: undefined, resultsThrough: undefined }))
    ).toEqual([]);
  });

  test('수집이 늦은 갈래의 0건만 아직 읽지 못한 수로 친다', () => {
    expect(isUnread(0, 'notices', ['notices'])).toBe(true);
    expect(isUnread(0, 'results', ['notices'])).toBe(false);
    expect(isUnread(0, 'all', ['notices'])).toBe(true);
    expect(isUnread(0, 'all', [])).toBe(false);
    expect(isUnread(3, 'notices', ['notices'])).toBe(false);
  });

  test('표지를 못 읽었으면 늦었다고 하지 않는다', () => {
    expect(lateLanes(null)).toEqual([]);
  });
});

describe('머리 줄의 늦음 표지', () => {
  test('두 갈래가 다 늦으면 더 이른 시각까지만 반영했다고 말한다', () => {
    expect(lateReach(marks('late'))).toEqual({ reach: '08:30까지 반영했어요' });
  });

  test('반영이 어제나 더 앞에서 멈췄으면 날을 함께 말한다', () => {
    const since = (resultsThrough: string) => lateReach(marks('late', { resultsThrough }));
    expect(since('2026-11-22T09:30:00Z')).toEqual({ reach: '어제 18:30까지 반영했어요' });
    expect(since('2026-11-20T09:30:00Z')).toEqual({ reach: '지난 금요일 18:30까지 반영했어요' });
  });

  test('한 갈래만 늦으면 어느 쪽인지 함께 말한다', () => {
    const fresh = marks('fresh');
    const late = marks('late');
    expect(lateReach({ ...fresh, notices: late.notices })).toEqual({
      reach: '공고 09:10까지 반영했어요'
    });
    expect(lateReach({ ...fresh, results: late.results })).toEqual({
      reach: '결과 08:30까지 반영했어요'
    });
  });

  test('반영한 시각을 모르면 표지만 남기고, 늦지 않았거나 못 읽었으면 표지도 없다', () => {
    expect(lateReach(marks('late', { resultsThrough: null }))).toEqual({ reach: null });
    expect(lateReach(marks('fresh'))).toBeNull();
    expect(lateReach(null)).toBeNull();
  });
});

const read = (
  builds: { readonly notices?: string | null; readonly results?: string | null },
  asOf = '2026-11-23T01:30:00Z'
) => ({ asOf, builds });

describe('응답을 다시 읽을 때', () => {
  test('읽은 갈래의 build가 모두 같으면 다시 읽지 않고, 하나라도 달라지면 다시 읽는다', () => {
    expect(isBehind(read({ results: '43' }), marks('fresh'))).toBe(false);
    expect(isBehind(read({ notices: '41', results: '43' }), marks('fresh'))).toBe(false);
    expect(isBehind(read({ notices: '40', results: '43' }), marks('fresh'))).toBe(true);
    expect(isBehind(read({ results: '42' }), marks('fresh'))).toBe(true);
  });

  test('읽지 않는 갈래의 build가 바뀐 것은 상관하지 않는다', () => {
    const moved = marks('fresh', { openAuctionBuildId: '99' });
    expect(isBehind(read({ results: '43' }), moved)).toBe(false);
  });

  test('build가 같아도 어제 읽은 답이면 다시 읽는다', () => {
    expect(isBehind(read({ results: '43' }, '2026-11-22T14:59:00Z'), marks('fresh'))).toBe(true);
  });

  test('표지보다 나중에 나온 응답은 build가 달라도 다시 읽지 않고, 표지가 낡았다고 본다', () => {
    const later = read({ notices: '41', results: '44' }, '2026-11-23T01:42:05Z');
    expect(isBehind(later, marks('fresh'))).toBe(false);
    expect(isAhead(later, marks('fresh'))).toBe(true);
    expect(isAhead(read({ results: '43' }, '2026-11-23T01:42:05Z'), marks('fresh'))).toBe(false);
    expect(isAhead(read({ results: '42' }), marks('fresh'))).toBe(false);
    expect(isAhead(later, null)).toBe(false);
  });

  test('build가 같아도 표지가 더 나중의 결과 수집을 담았으면 다시 읽는다', () => {
    const at = (resultsThrough: string | null) =>
      isBehind({ ...read({ results: '43' }), resultsThrough }, marks('fresh'));
    expect(at('2026-11-22T23:25:00Z')).toBe(true);
    expect(at('2026-11-22T23:30:00Z')).toBe(false);
    expect(at(null)).toBe(false);
    const known = { ...read({ results: '43' }), resultsThrough: '2026-11-22T23:25:00Z' };
    expect(isBehind(known, marks('fresh', { resultsThrough: undefined }))).toBe(false);
  });

  test('표지보다 나중에 나와 더 나중의 결과 수집을 담은 응답이 있으면 표지가 낡았다고 본다', () => {
    const later = read({ results: '43' }, '2026-11-23T01:42:05Z');
    const at = (resultsThrough: string) => isAhead({ ...later, resultsThrough }, marks('fresh'));
    expect(at('2026-11-23T01:42:01Z')).toBe(true);
    expect(at('2026-11-22T23:30:00Z')).toBe(false);
  });

  test('표지나 활성 build를 모르면 다시 읽지 않는다', () => {
    const unknown = marks('fresh', { roundSummaryBuildId: null });
    expect(isBehind(read({ results: '42' }), null)).toBe(false);
    expect(isBehind(read({ results: '42' }), unknown)).toBe(false);
  });
});

describe('두 응답의 build', () => {
  test('함께 읽은 갈래가 모두 같으면 어긋나지 않았고, 다르면 어느 갈래가 어떻게 다른지 적는다', () => {
    const counts = read({ notices: '41', results: '43' });
    expect(buildsApart(counts, read({ notices: '41', results: '43' }))).toBeNull();
    expect(buildsApart(counts, read({ results: '43' }))).toBeNull();
    expect(buildsApart(counts, read({ results: '44' }))).toBe('results 43 44');
    expect(buildsApart(counts, read({ notices: '40', results: '44' }))).toBe(
      'notices 41 40, results 43 44'
    );
  });

  test('build가 같아도 담은 결과 수집의 시각이 다르면 어긋난 것으로 본다', () => {
    const [before, after] = ['2026-11-23T01:25:00Z', '2026-11-23T01:30:00Z'];
    const counts = { ...read({ notices: '41', results: '43' }), resultsThrough: before };
    expect(buildsApart(counts, { ...read({ results: '43' }), resultsThrough: after })).toBe(
      `through ${before} ${after}`
    );
    expect(buildsApart(counts, { ...read({ results: '43' }), resultsThrough: before })).toBeNull();
    expect(buildsApart(counts, read({ notices: '41' }))).toBeNull();
  });

  test('build를 모르는 갈래는 견주지 않는다', () => {
    expect(buildsApart(read({ results: null }), read({ results: '44' }))).toBeNull();
  });
});
