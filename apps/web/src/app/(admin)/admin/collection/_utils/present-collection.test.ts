import { describe, expect, test } from 'bun:test';

import type { CollectionTick } from '@/api/operator';

import {
  agoText,
  durationText,
  elapsedAgainstBasis,
  intervalText,
  judgeWindowText,
  medianText,
  momentText,
  openViolationsAsideText,
  previousMedianText,
  seoulDay,
  emptyTicksSinceProductive,
  tickResultText
} from './present-collection';

const observedAt = '2026-12-10T05:32:05Z';

describe('수집 관제 화면 글', () => {
  test('경과는 관측 시각에서 내림으로 센다', () => {
    expect(agoText('2026-12-10T05:31:30Z', observedAt)).toBe('방금');
    expect(agoText('2026-12-10T04:47:30Z', observedAt)).toBe('44분 전');
    expect(agoText('2026-12-10T02:00:00Z', observedAt)).toBe('3시간 전');
    expect(agoText('2026-12-07T05:00:00Z', observedAt)).toBe('3일 전');
  });

  test('경과와 기준은 늘 같은 단위로 나란히 쓴다', () => {
    expect(elapsedAgainstBasis('2026-12-09T21:00:00Z', 3000, observedAt)).toEqual({
      elapsed: '8시간 전',
      basis: '기준 50시간'
    });
    expect(elapsedAgainstBasis('2026-12-10T05:20:00Z', 45, observedAt)).toEqual({
      elapsed: '12분 전',
      basis: '기준 45분'
    });
    expect(elapsedAgainstBasis('2026-12-10T00:30:00Z', 45, observedAt)).toEqual({
      elapsed: '302분 전',
      basis: '기준 45분'
    });
    expect(elapsedAgainstBasis(null, null, observedAt)).toEqual({
      elapsed: '없음',
      basis: '감시 안 함'
    });
  });

  test('주기·감시 시간대·걸린 시간·중앙값을 사람이 읽는 꼴로 쓴다', () => {
    expect(intervalText(10)).toBe('10분마다');
    expect(intervalText(1440)).toBe('24시간마다');
    expect(intervalText(90)).toBe('90분마다');
    expect(
      judgeWindowText({
        ruleVersion: '2026-12-10.1',
        evidence: '',
        expectedIntervalMinutes: 10,
        minItems: 0,
        productiveStaleAfterMinutes: 45,
        productiveStaleMinRuns: 3,
        judgeWeekdaysOnly: true,
        judgeStartHour: 9,
        judgeEndHour: 16
      })
    ).toBe('평일 09:00~16:59');
    expect(durationText('2026-12-10T05:00:00Z', '2026-12-10T05:00:48Z')).toBe('48초');
    expect(durationText('2026-12-10T05:00:00Z', '2026-12-10T06:04:30Z')).toBe('1시간 4분');
    expect(medianText('1740.5')).toBe('1,740.5건');
    expect(medianText('2.0')).toBe('2건');
  });

  test('시각은 서울 기준이다', () => {
    expect(momentText('2026-12-10T05:30:02Z', true)).toBe('12-10 14:30:02');
    expect(seoulDay('2026-12-09T15:30:00Z')).toEqual({ key: '2026-12-10', text: '12월 10일 (목)' });
  });

  test('실행 결과는 생산 여부와 끝 기록 없는 run 상태를 말로 옮긴다', () => {
    const base = {
      workflowName: 'w',
      runIds: ['00000000-0000-4000-8000-000000000001'],
      startedAt: observedAt
    };
    expect(
      tickResultText({
        ...base,
        outcome: 'published',
        endedAt: observedAt,
        publishedCount: 0,
        excludedCount: 0,
        expectedCount: 0,
        productive: false
      })
    ).toBe('0건 발행');
    expect(tickResultText({ ...base, outcome: 'unfinished', runStatus: 'validated' })).toBe(
      '발행 대기'
    );
    expect(
      tickResultText({
        ...base,
        outcome: 'failed',
        endedAt: observedAt,
        failureCategory: 'SOURCE_CONTRACT'
      })
    ).toBe('실패');
  });

  test('마지막 생산 뒤 0건 발행 실행은 run이 아니라 실행 단위로 센다', () => {
    const published = (startedAt: string, productive: boolean): CollectionTick => ({
      outcome: 'published',
      workflowName: 'w',
      runIds: ['a', 'b'],
      startedAt,
      endedAt: startedAt,
      publishedCount: productive ? 2 : 0,
      excludedCount: 0,
      expectedCount: productive ? 2 : 0,
      productive
    });
    const ticks = [
      published('2026-12-10T05:20:00Z', false),
      published('2026-12-10T05:10:00Z', false),
      published('2026-12-10T05:00:00Z', true),
      published('2026-12-10T04:50:00Z', false)
    ];
    expect(emptyTicksSinceProductive(ticks, '2026-12-10T05:00:00Z')).toBe(2);
    expect(emptyTicksSinceProductive(ticks, '2026-12-10T04:00:00Z')).toBeNull();
    expect(emptyTicksSinceProductive(ticks, null)).toBeNull();
  });

  test('직전 중앙값은 표본이 가득 차면 수를 적지 않고, 직전 발행이 없으면 그렇게 말한다', () => {
    expect(previousMedianText('7.5', 5)).toBe('직전 5회 중앙값 7.5건');
    expect(previousMedianText('12.0', 14)).toBe('직전 중앙값 12건');
    expect(previousMedianText(null, 0)).toBe('직전 발행 없음');
  });

  test('열린 경보 머리 옆은 잘렸으면 보이는 수, 아니면 마지막 감시 시각, 감시 기록이 없으면 비운다', () => {
    const shown = [{}, {}] as never[];
    expect(
      openViolationsAsideText({
        openViolationTotal: 1234,
        openViolations: shown,
        lastEvaluationAt: null
      })
    ).toBe('1,234건 중 2건');
    expect(
      openViolationsAsideText({
        openViolationTotal: 2,
        openViolations: shown,
        lastEvaluationAt: '2026-12-10T05:30:00Z'
      })
    ).toBe('마지막 감시 14:30:00');
    expect(
      openViolationsAsideText({ openViolationTotal: 0, openViolations: [], lastEvaluationAt: null })
    ).toBeUndefined();
  });
});
