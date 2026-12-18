import { describe, expect, test } from 'bun:test';

import { RESULTS_NOW, myLedgerResponse } from '@/app/(workspace)/results/__fixtures__/my-results';

import { presentMineHead } from './present-mine-head';

const ids = ['101', '102', '103'];
const read = (month: string | null) =>
  myLedgerResponse({
    businessIds: [],
    allBusinessIds: ids,
    month,
    result: null,
    cursor: null,
    ids: []
  });

describe('결과 내 공고 판 머리', () => {
  test('답 숫자는 고른 달의 낙찰 수이고 한 줄과 칩은 서버가 센 갈래 수다', () => {
    const response = read(null);
    const head = presentMineHead(response, RESULTS_NOW);
    expect(head.monthLabel).toBe('12월');
    expect(head.won).toBe(`${response.summary.won}건`);
    expect(head.line).toEqual([
      `넣은 공고 ${response.summary.total}건`,
      `하한 위 ${response.summary.aboveFloor}건`,
      `하한미달 ${response.summary.belowFloor}건`
    ]);
    expect(head.chips.find((chip) => chip.value === 'all')?.count).toBe(response.summary.total);
  });

  test('이번 달 기준 줄은 수집 시각을, 지난달은 그 달 이름을 말한다', () => {
    expect(presentMineHead(read(null), RESULTS_NOW).meta).toBe(
      '12-14 (월) 11:20 기준 · 개찰한 내 공고'
    );
    expect(presentMineHead(read('2026-11'), RESULTS_NOW).meta).toBe('11월 개찰한 내 공고');
  });

  test('달 칩은 최근 넉 달만 두고, 손으로 고른 먼 달은 그 칩을 더한다', () => {
    expect(presentMineHead(read(null), RESULTS_NOW).months.map((month) => month.label)).toEqual([
      '9월',
      '10월',
      '11월',
      '12월'
    ]);
    const far = presentMineHead(read('2026-03'), RESULTS_NOW).months;
    expect(far.map((month) => month.label)).toEqual(['3월', '9월', '10월', '11월', '12월']);
    expect(far.find((month) => month.current)?.month).toBe('2026-03');
  });

  test('명단 대기 칩은 그 갈래가 있을 때만 서고, 빈 달은 앞 달 길을 낸다', () => {
    const response = read(null);
    const head = presentMineHead(
      { ...response, summary: { ...response.summary, rosterPending: 0 } },
      RESULTS_NOW
    );
    expect(head.chips.map((chip) => chip.label)).not.toContain('명단 대기');
    expect(presentMineHead(read('2026-10'), RESULTS_NOW).previous).toEqual({
      month: '2026-09',
      label: '9월'
    });
  });

  test('해가 다른 달은 해를 붙인다', () => {
    const response = read('2026-11');
    const months = [{ month: '2025-12', count: 0 }, ...response.months.slice(1)];
    expect(presentMineHead({ ...response, month: '2025-12', months }, RESULTS_NOW).monthLabel).toBe(
      '2025년 12월'
    );
  });
});
