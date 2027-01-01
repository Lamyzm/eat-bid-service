import { describe, expect, test } from 'bun:test';

import type { OperatorAccountSeat } from '@/api/operator';

import { assignedAreas } from './present-areas';

const seat = (
  accountSeatId: string,
  code: string,
  label: string,
  item: OperatorAccountSeat['item']
) =>
  ({
    accountSeatId,
    area: { codeValueId: `9${code}`, scheme: 'eat:eligibility-area', code, label },
    item,
    addedAt: '2026-12-31T01:00:00Z',
    addedByPrincipalId: '1',
    otherAccounts: []
  }) satisfies OperatorAccountSeat;

describe('고객이 맡은 지역', () => {
  test('같은 지역의 품목을 한 줄에 모으고 넣은 차례가 아니라 품목 차례로 적는다', () => {
    expect(
      assignedAreas([
        seat('3', '15653', '경남/김해시', '가금류'),
        seat('1', '02000', '부산/전체', '육류'),
        seat('2', '15653', '경남/김해시', '육류')
      ])
    ).toEqual([
      { areaCodeValueId: '915653', name: '경남 김해시', items: '육류, 가금류' },
      { areaCodeValueId: '902000', name: '부산 전체', items: '육류' }
    ]);
  });

  test('든 자리가 없으면 빈 목록이다', () => {
    expect(assignedAreas([])).toEqual([]);
  });
});
