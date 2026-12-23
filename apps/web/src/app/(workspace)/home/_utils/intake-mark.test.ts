import type { IntakeStatusV1Response } from '@/api/intake';
import { describe, expect, test } from 'bun:test';

import { isBehind, lateIntake, lateReach } from './intake-mark';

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
  test('서버가 늦다고 한 갈래만 늦고, 그 갈래가 반영한 시각을 말한다', () => {
    const fresh = marks('fresh');
    const late = marks('late');
    expect(lateIntake(fresh)).toBeNull();
    expect(lateIntake(marks('collecting'))).toBeNull();
    expect(lateIntake({ ...fresh, results: late.results })).toEqual({
      lanes: ['results'],
      through: '08:30'
    });
    expect(lateIntake({ ...fresh, notices: late.notices })).toEqual({
      lanes: ['notices'],
      through: '09:10'
    });
  });

  test('두 갈래가 다 늦으면 더 이른 시각까지만 반영됐다고 본다', () => {
    expect(lateIntake(marks('late'))).toEqual({ lanes: ['notices', 'results'], through: '08:30' });
  });

  test('반영이 어제나 더 앞에서 멈췄으면 날을 함께 말한다', () => {
    const yesterday = marks('late', { resultsThrough: '2026-11-22T09:30:00Z' });
    const friday = marks('late', { resultsThrough: '2026-11-20T09:30:00Z' });
    expect(lateIntake(yesterday)?.through).toBe('어제 18:30');
    expect(lateIntake(friday)?.through).toBe('지난 금요일 18:30');
  });

  test('표지를 못 읽었으면 늦었다고 하지 않는다', () => {
    expect(lateIntake(null)).toBeNull();
  });
});

describe('머리 줄의 늦음 표지', () => {
  test('두 갈래가 다 늦으면 더 이른 시각까지만 반영했다고 말한다', () => {
    expect(lateReach(marks('late'))).toEqual({ reach: '08:30까지 반영했어요' });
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

  test('표지나 활성 build를 모르면 다시 읽지 않는다', () => {
    const unknown = marks('fresh', { roundSummaryBuildId: null });
    expect(isBehind(read({ results: '42' }), null)).toBe(false);
    expect(isBehind(read({ results: '42' }), unknown)).toBe(false);
  });
});
