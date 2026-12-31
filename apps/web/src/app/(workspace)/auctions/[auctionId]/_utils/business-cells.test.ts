import { describe, expect, test } from 'bun:test';

import { cellPage, isFew, type BusinessCell } from './business-cells';

const cell = (index: number): BusinessCell => ({
  businessId: String(index),
  name: `${index}번 사업장`,
  main: { kind: 'none', reason: '계산 전' },
  note: null,
  suggested: null,
  amount: null,
  copy: null
});
const cells = (count: number) => Array.from({ length: count }, (_, index) => cell(index + 1));
const ids = (page: ReturnType<typeof cellPage>) => page.shown.map(({ businessId }) => businessId);

describe('맨 위 칸에 세울 사업장', () => {
  test('열 곳까지는 모두 보이고 나머지 칸이 없다', () => {
    expect(ids(cellPage(cells(10), '3'))).toHaveLength(10);
    expect(cellPage(cells(10), '3').rest).toBe(0);
  });

  test('열 곳을 넘으면 앞의 아홉 곳과 나머지 수를 보인다', () => {
    const page = cellPage(cells(14), '3');
    expect(ids(page)).toEqual(['1', '2', '3', '4', '5', '6', '7', '8', '9']);
    expect(page.rest).toBe(5);
  });

  test('고른 사업장이 뒤에 있으면 마지막 자리에 세워 늘 보인다', () => {
    const page = cellPage(cells(14), '12');
    expect(ids(page)).toEqual(['1', '2', '3', '4', '5', '6', '7', '8', '12']);
    expect(page.rest).toBe(5);
  });

  test('다섯 곳까지는 칸이 커서 금액도 선다', () => {
    expect([isFew(5), isFew(6)]).toEqual([true, false]);
  });
});
