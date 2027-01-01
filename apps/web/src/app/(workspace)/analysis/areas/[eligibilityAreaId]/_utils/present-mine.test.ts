import { describe, expect, test } from 'bun:test';

import {
  WORK_BUSINESSES,
  WORK_ROWS,
  workBoardResponse
} from '@/app/(workspace)/work/__fixtures__/work-board';

import { presentOpen } from './present-mine';

const BUSINESSES = WORK_BUSINESSES.map(({ businessId }, index) => ({
  businessId,
  name: `사업장 ${index + 1}`
}));
const ROW = WORK_ROWS[0]!;

function firstRow(row: (typeof WORK_ROWS)[number], businesses = BUSINESSES) {
  const view = presentOpen(workBoardResponse([row]), businesses);
  if (view.kind !== 'rows') throw new Error('열린 공고 줄이 없다');
  return view.rows[0]!;
}

describe('지역 상세의 열린 공고 줄', () => {
  test('계약한 지역에 열리지 않은 공고는 값 없음이라고만 말하고 넣을 수 없다고 말하지 않는다', () => {
    const outside = {
      ...ROW,
      businessCells: BUSINESSES.map(({ businessId }) => ({
        registeredBusinessId: businessId,
        cell: { state: 'out-of-area' as const }
      }))
    };

    const shown = firstRow(outside);

    expect(shown.notice.businesses).toBe('값 없음');
    expect(shown.value).toBeNull();
  });

  test('값이 있는 공고는 사업장 이름을 그대로 두고, 등록한 사업장이 없으면 넣을 사업장이 없다고 말한다', () => {
    expect(firstRow(ROW).notice.businesses).toStartWith('사업장 1 외');
    expect(firstRow({ ...ROW, businessCells: [] }, []).notice.businesses).toBe('넣을 사업장 없음');
  });
});
