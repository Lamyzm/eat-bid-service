import { describe, expect, test } from 'bun:test';

import type { OperatorSharedCounterpart } from '@/api/operator';

import { counterpartRowOf } from './counterpart-row';

const counterpart: OperatorSharedCounterpart = {
  customer: { workspaceId: '5', name: { kind: 'unnamed' }, standing: 'active' },
  registeredBusinessId: '51',
  businessNumber: '1248100998',
  label: '여우비축산',
  sharedCount: 41,
  ownAttemptCount: 100,
  counterpartAttemptCount: 60,
  ownBasis: 'bids',
  counterpartBasis: 'bids',
  lastSharedOn: '2026-12-08'
};

describe('함께 넣은 고객 한 줄', () => {
  test('이 사업장 쪽 비율은 막대와 수로, 상대 쪽 비율은 상태와 함께 글로 쓴다', () => {
    expect(counterpartRowOf(counterpart)).toEqual({
      workspaceId: '5',
      name: '여우비축산',
      shortName: '여우비축산',
      ownRatio: 0.41,
      ownPercent: '41%',
      count: '41건',
      theirs: '이용 중 · 투찰 60건 중 41건(68%)',
      byArea: false
    });
  });

  test('좁은 칸에는 법인 앞말을 뗀 상호를 보인다', () => {
    const row = counterpartRowOf({ ...counterpart, label: '농업회사법인 주식회사 여우비축산' });
    expect(row.name).toBe('농업회사법인 주식회사 여우비축산');
    expect(row.shortName).toBe('여우비축산');
  });

  test('상대를 넣을 지역으로 셌으면 투찰이 아니라 넣을 지역 공고라고 쓴다', () => {
    const row = counterpartRowOf({ ...counterpart, counterpartBasis: 'areas' });
    expect(row.theirs).toBe('이용 중 · 넣을 지역 공고 60건 중 41건(68%)');
    expect(row.byArea).toBe(true);
  });

  test('한 곳을 고객 여럿이 등록했으면 상태를 적지 않는다', () => {
    expect(counterpartRowOf(counterpart, 2).theirs).toBe('투찰 60건 중 41건(68%)');
  });
});
