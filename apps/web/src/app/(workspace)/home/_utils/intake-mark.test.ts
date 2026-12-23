import type { IntakeStatusV1Response } from '@/api/intake';
import { describe, expect, test } from 'bun:test';

import { collectedAt, isBehind, lateIntake, lateReach, lateSentence } from './intake-mark';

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

describe('전국 칸의 수집 늦음', () => {
  test('서버가 늦다고 한 갈래만 늦고, 그 갈래가 반영한 시각을 말한다', () => {
    expect(lateIntake(marks('fresh'), 'results')).toBeNull();
    expect(lateIntake(marks('collecting'), 'results')).toBeNull();
    expect(lateIntake(marks('late'), 'results')).toEqual({ through: '08:30' });
    expect(lateIntake(marks('late'), 'notices')).toEqual({ through: '09:10' });
  });

  test('반영이 어제나 더 앞에서 멈췄으면 날을 함께 말한다', () => {
    const yesterday = marks('late', { resultsThrough: '2026-11-22T09:30:00Z' });
    const friday = marks('late', { resultsThrough: '2026-11-20T09:30:00Z' });
    expect(lateIntake(yesterday, 'results')).toEqual({ through: '어제 18:30' });
    expect(lateIntake(friday, 'results')).toEqual({ through: '지난 금요일 18:30' });
  });

  test('표지를 못 읽었으면 늦었다고 하지 않는다', () => {
    expect(lateIntake(null, 'results')).toBeNull();
  });

  test('안내 문장은 시각을 알 때와 모를 때가 다르다', () => {
    expect(lateSentence({ through: '08:30' }, 'results')).toBe(
      '수집이 늦어 08:30 뒤 결과는 아직 없어요'
    );
    expect(lateSentence({ through: null }, 'notices')).toBe(
      '수집이 늦어 새 공고가 아직 반영되지 않았어요'
    );
  });
});

describe('마지막 수집 시각', () => {
  test('수집을 마친 시각을 쓰고, 오늘이 아니면 날을 앞에 붙인다', () => {
    const at = (lastPublishedAt: string | null) => ({
      ...marks('fresh'),
      results: { state: 'fresh' as const, lastPublishedAt, runningSince: null }
    });
    expect(collectedAt(at('2026-11-23T01:21:00Z'), 'results')).toBe('10:21');
    expect(collectedAt(at('2026-11-22T09:30:00Z'), 'results')).toBe('어제 18:30');
    expect(collectedAt(at(null), 'results')).toBeNull();
    expect(collectedAt(null, 'results')).toBeNull();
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

describe('전국 칸이 다시 읽을 때', () => {
  const read = (buildId: string | null, asOf = '2026-11-23T01:30:00Z') => ({
    meta: { asOf, lineage: { buildId } }
  });

  test('갈래의 build가 같으면 다시 읽지 않고, 달라지면 그 갈래만 다시 읽는다', () => {
    expect(isBehind(read('43'), marks('fresh'), 'results')).toBe(false);
    expect(isBehind(read('41'), marks('fresh'), 'notices')).toBe(false);
    expect(isBehind(read('42'), marks('fresh'), 'results')).toBe(true);
  });

  test('build가 같아도 어제 읽은 답이면 다시 읽는다', () => {
    expect(isBehind(read('43', '2026-11-22T14:59:00Z'), marks('fresh'), 'results')).toBe(true);
  });

  test('표지나 활성 build를 모르면 다시 읽지 않는다', () => {
    expect(isBehind(read('42'), null, 'results')).toBe(false);
    expect(isBehind(read('42'), marks('fresh', { roundSummaryBuildId: null }), 'results')).toBe(
      false
    );
  });
});
