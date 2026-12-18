import { describe, expect, test } from 'bun:test';

import { myLedgerResponse } from '@/app/(workspace)/results/__fixtures__/my-results';

import { presentMineHead } from './present-mine-head';

const ids = ['101', '102', '103'];

describe('결과 머리', () => {
  test('답 숫자는 고른 달의 낙찰 수이고 한 줄 요약과 칩은 서버가 센 갈래 수다', () => {
    const response = myLedgerResponse({ businessIds: [], allBusinessIds: ids, month: null, result: null, cursor: null, ids: [] });
    const head = presentMineHead(response);
    expect(head.heroLabel).toBe('12월 낙찰');
    expect(head.won).toBe(String(response.summary.won));
    expect(head.line[0]).toEqual({ label: '넣은 공고', count: `${response.summary.total}건` });
    expect(head.chips.find((chip) => chip.value === 'all')?.count).toBe(response.summary.total);
    expect(head.line.map((entry) => entry.label)).toEqual(['넣은 공고', '하한 위', '하한미달']);
    expect(head.months.map((month) => month.label)).toEqual(['9월', '10월', '11월', '12월']);
    expect(head.months.at(-1)).toMatchObject({ month: '2026-12', label: '12월', current: true });
  });

  test('주소로 넉 달보다 앞 달을 골랐으면 그 달을 달 칩 맨 앞에 더한다', () => {
    const response = myLedgerResponse({ businessIds: [], allBusinessIds: ids, month: '2026-03', result: null, cursor: null, ids: [] });
    const head = presentMineHead(response);
    expect(head.months.map((month) => month.label)).toEqual(['3월', '9월', '10월', '11월', '12월']);
    expect(head.months[0]?.current).toBe(true);
    expect(head.monthLabel).toBe('3월');
    expect(head.previous).toEqual({ month: '2026-02', label: '2월' });
  });

  test('해가 다른 달은 해를 붙인다', () => {
    const response = myLedgerResponse({ businessIds: [], allBusinessIds: ids, month: '2026-11', result: null, cursor: null, ids: [] });
    const head = presentMineHead({ ...response, month: '2025-12', months: [{ month: '2025-12', count: 0 }, ...response.months.slice(1)] });
    expect(head.months[0]?.label).toBe('2025년 12월');
    expect(head.heroLabel).toBe('2025년 12월 낙찰');
  });
});
