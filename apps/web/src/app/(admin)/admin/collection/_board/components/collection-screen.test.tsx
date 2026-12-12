import { afterEach, describe, expect, test } from 'bun:test';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, render, within } from '@testing-library/react';

import type {
  CollectionBoardV1Response,
  CollectionSourceSummary,
  MonitoringViolation
} from '@/api/operator';

import { CollectionScreen } from './collection-screen';

afterEach(cleanup);

const observedAt = '2026-12-10T05:32:05Z';

function source(overrides: Partial<CollectionSourceSummary> = {}): CollectionSourceSummary {
  return {
    collectionSourceId: '1',
    source: 'eat',
    mode: 'notice',
    expectation: {
      ruleVersion: 'v1',
      evidence: '',
      expectedIntervalMinutes: 10,
      minItems: 0,
      productiveStaleAfterMinutes: 45,
      productiveStaleMinRuns: 3,
      judgeWeekdaysOnly: true,
      judgeStartHour: 9,
      judgeEndHour: 16
    },
    inJudgeWindow: true,
    lastTick: null,
    lastPublishedTick: null,
    lastProductiveAt: '2026-12-10T05:20:00Z',
    emptyPublishedRunsSinceProductive: 2,
    previousPublishedMedian: null,
    previousPublishedSampleSize: 0,
    lastFailedTick: null,
    failedTicks7d: 0,
    unfinishedTickCount: 0,
    oldestUnfinishedTick: null,
    unnamedUnfinishedRunCount: 0,
    ...overrides
  };
}

const runIds = ['00000000-0000-4000-8000-000000000001'];

function violation(id: number): MonitoringViolation {
  return {
    violationId: String(id),
    violationKey: `k-${id}`,
    expectationKey: 'notice',
    severity: 'normal',
    title: `경보 ${id}`,
    detail: '',
    runbook: '',
    firstSeenAt: '2026-12-10T05:00:00Z',
    lastSeenAt: '2026-12-10T05:30:00Z',
    observation: 'observed',
    lastNotifiedAt: null
  };
}

function board(overrides: Partial<CollectionBoardV1Response> = {}): CollectionBoardV1Response {
  return {
    observedAt,
    lastEvaluationAt: '2026-12-10T05:30:00Z',
    openViolationTotal: 0,
    openViolations: [],
    sources: [source()],
    ...overrides
  } as CollectionBoardV1Response;
}

function show(response: CollectionBoardV1Response) {
  const client = new QueryClient({
    defaultOptions: { queries: { staleTime: Infinity, retry: false, refetchInterval: false } }
  });
  return render(
    <QueryClientProvider client={client}>
      <CollectionScreen initial={{ kind: 'board', response }} />
    </QueryClientProvider>
  );
}

function sectionAside(screen: ReturnType<typeof render>, title: string) {
  const heading = screen.getByRole('heading', { name: title });
  return heading.parentElement?.querySelector('p')?.textContent ?? null;
}

function rowCells(screen: ReturnType<typeof render>) {
  const table = screen.getByRole('table', { name: '모드' });
  const [, , row] = within(table).getAllByRole('row');
  return within(row!)
    .getAllByRole('cell')
    .map((cell) => cell.textContent);
}

describe('수집 관제 보드', () => {
  test('열린 경보 머리 옆은 잘렸으면 보이는 수, 아니면 마지막 감시 시각, 감시 기록이 없으면 비운다', () => {
    expect(sectionAside(show(board()), '열린 경보')).toBe('마지막 감시 14:30:00');
    cleanup();
    expect(sectionAside(show(board({ lastEvaluationAt: null })), '열린 경보')).toBeNull();
    cleanup();
    const truncated = show(
      board({ openViolationTotal: 1234, openViolations: [violation(1), violation(2)] })
    );
    expect(sectionAside(truncated, '열린 경보')).toBe('1,234건 중 2건');
    expect(sectionAside(truncated, '모드')).toBe('1개');
  });

  test('모드가 없으면 표 대신 빈 글을 쓴다', () => {
    const screen = show(board({ sources: [] }));
    expect(screen.getByText('등록된 수집 모드가 없어요')).toBeTruthy();
    expect(screen.queryByRole('table', { name: '모드' })).toBeNull();
  });

  test('실행·발행·실패·종료 기록이 없는 모드는 칸마다 없음을 말한다', () => {
    expect(rowCells(show(board()))).toEqual([
      'notice10분마다',
      '12분 전감시 시간 안기준 45분',
      'run 2개기준 run 3개',
      '실행 없음',
      '발행 없음',
      '없음',
      '없음',
      '없음'
    ]);
  });

  test('모드 한 줄은 직전 중앙값의 표본 수, 실패 분류, 끝나지 않은 실행을 칸마다 적는다', () => {
    const published = {
      outcome: 'published' as const,
      workflowName: 'wf',
      runIds,
      startedAt: '2026-12-10T05:10:00Z',
      endedAt: '2026-12-10T05:11:00Z',
      publishedCount: 1200,
      excludedCount: 3,
      expectedCount: 1200,
      productive: true
    };
    const cells = rowCells(
      show(
        board({
          sources: [
            source({
              expectation: { ...source().expectation, productiveStaleAfterMinutes: null },
              inJudgeWindow: null,
              lastTick: published,
              lastPublishedTick: published,
              previousPublishedMedian: '7.5',
              previousPublishedSampleSize: 5,
              lastFailedTick: {
                outcome: 'failed',
                workflowName: 'wf',
                runIds,
                startedAt: '2026-12-10T03:00:00Z',
                endedAt: '2026-12-10T03:01:00Z',
                failureCategory: 'timeout'
              },
              failedTicks7d: 4,
              unfinishedTickCount: 2,
              oldestUnfinishedTick: {
                outcome: 'unfinished',
                workflowName: 'wf',
                runIds,
                startedAt: '2026-12-10T05:00:00Z',
                runStatus: 'running'
              },
              unnamedUnfinishedRunCount: 5
            })
          ]
        })
      )
    );
    expect(cells).toEqual([
      'notice10분마다',
      '12분 전감시 안 함',
      'run 2개',
      '발행시작 22분 전',
      '1,200건제외 3건직전 5회 중앙값 7.5건',
      '4회2시간 전timeout',
      '2개수집 중, 32분 전 시작',
      '5개'
    ]);
  });

  test('직전 중앙값은 표본이 가득 차면 수를 적지 않고, 직전 발행이 없으면 그렇게 말한다', () => {
    const published = {
      outcome: 'published' as const,
      workflowName: 'wf',
      runIds,
      startedAt: '2026-12-10T05:10:00Z',
      endedAt: '2026-12-10T05:11:00Z',
      publishedCount: 0,
      excludedCount: 0,
      expectedCount: 0,
      productive: false
    };
    const full = rowCells(
      show(
        board({
          sources: [
            source({
              lastPublishedTick: published,
              previousPublishedMedian: '12.0',
              previousPublishedSampleSize: 14
            })
          ]
        })
      )
    );
    expect(full[4]).toBe('0건직전 중앙값 12건');
    cleanup();
    const none = rowCells(show(board({ sources: [source({ lastPublishedTick: published })] })));
    expect(none[4]).toBe('0건직전 발행 없음');
  });
});
