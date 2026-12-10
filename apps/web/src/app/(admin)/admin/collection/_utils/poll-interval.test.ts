import { describe, expect, test } from 'bun:test';

import type { CollectionSourceSummary } from '@/api/operator';
import { IDLE_POLL_MS, RUNNING_POLL_MS, pollIntervalOf } from './poll-interval';

function withLastTick(lastTick: unknown): CollectionSourceSummary {
  return { lastTick } as unknown as CollectionSourceSummary;
}

const unfinished = (runStatus: string) => ({
  outcome: 'unfinished',
  workflowName: 'w-1',
  runIds: ['r'],
  startedAt: '2026-12-10T05:00:00Z',
  runStatus
});

describe('수집 관제 다시 읽기 주기', () => {
  test('어느 모드든 마지막 실행이 수집 중이면 2.5초다', () => {
    expect(pollIntervalOf([withLastTick(null), withLastTick(unfinished('running'))])).toBe(
      RUNNING_POLL_MS
    );
  });

  test('시작 전·발행 대기로 남은 실행은 보드를 빠른 주기에 묶지 않는다', () => {
    expect(
      pollIntervalOf([withLastTick(unfinished('planned')), withLastTick(unfinished('validated'))])
    ).toBe(IDLE_POLL_MS);
    expect(pollIntervalOf([])).toBe(IDLE_POLL_MS);
  });
});
