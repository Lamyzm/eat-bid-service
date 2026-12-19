import { describe, expect, test } from 'bun:test';

import type { CollectionBoardRead, OperatorTaskListV1Response } from '@/api/operator';
import { lastCollectedText, taskSummaryCells } from './present-summary';

const observedAt = '2026-12-19T00:12:00Z';

function boardWith(lastProductive: readonly (string | null)[]): CollectionBoardRead {
  return {
    kind: 'board',
    response: {
      observedAt,
      lastEvaluationAt: null,
      openViolationTotal: 0,
      openViolations: [],
      sources: lastProductive.map((at) => ({ lastProductiveAt: at }))
    }
  } as unknown as CollectionBoardRead;
}

const tasks = {
  groups: [
    { kind: 'new-customer', count: 2, items: [] },
    { kind: 'expiring', count: 3, items: [] },
    { kind: 'expired', count: 1, items: [] },
    { kind: 'unset-area', count: 4, items: [] },
    { kind: 'follow-up', count: 2, items: [] }
  ]
} as unknown as OperatorTaskListV1Response;

describe('할 일 첫 화면 요약 네 칸', () => {
  test('마지막 수집은 모드들의 마지막 건수 있던 회차 가운데 가장 늦은 시각이다', () => {
    expect(
      lastCollectedText(boardWith(['2026-12-18T23:00:00Z', '2026-12-19T00:08:00Z', null]))
    ).toBe('4분 전');
  });

  test('건수 있던 회차가 없으면 아직 없음, 권한이 빠지면 줄표다', () => {
    expect(lastCollectedText(boardWith([null]))).toBe('아직 없음');
    expect(lastCollectedText({ kind: 'forbidden' })).toBe('–');
  });

  test('남은 할 일은 묶음 수의 합이고, 이용 중 고객은 고객 목록 이용 중 칩과 같은 수로 그 목록에 간다', () => {
    const customers = {
      kind: 'customers',
      response: { counts: { all: 9, new: 2, active: 6, ending: 3, expired: 1, noValue: 0 } }
    } as never;
    expect(taskSummaryCells(tasks, customers, boardWith([]))).toEqual([
      { term: '남은 할 일', value: '12건', href: null },
      { term: '이용 중 고객', value: '6곳', href: '/admin/customers?state=active' },
      { term: '7일 안에 만료', value: '3곳', href: '/admin?kind=expiring' },
      { term: '마지막 수집', value: '아직 없음', href: '/admin/collection' }
    ]);
    expect(taskSummaryCells(tasks, { kind: 'forbidden' }, boardWith([]))[1]?.value).toBe('–');
  });
});
