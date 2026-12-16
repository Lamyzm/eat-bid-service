import { describe, expect, test } from 'bun:test';

import { RESULTS_NOW, myLedgerRows } from '@/app/(workspace)/results/__fixtures__/my-results';

import { presentLedgerGroups } from './present-ledger-groups';

const groups = presentLedgerGroups({
  rows: myLedgerRows(['101', '102', '103']),
  businessName: (id) => `사업장 ${id}`,
  now: RESULTS_NOW
});

describe('결과 목록 날 묶음', () => {
  test('개찰 늦은 날이 위이고 오늘 묶음 머리는 오늘을 붙이며 개찰 전 줄을 다음 시각과 함께 접는다', () => {
    const [today, yesterday] = groups;
    expect(today?.head.title).toBe('오늘 12-14 (월)');
    expect(today?.head.folded).toBe('개찰 전 3건 · 다음 개찰은 13:00');
    expect(today?.rows.some((row) => row.beforeOpening)).toBe(false);
    expect(yesterday?.head.title).toBe('12-11 (금)');
  });

  test('같은 공고의 둘째 사업장 줄은 이어진 줄이고 첫 줄은 아니다', () => {
    const rows = groups.flatMap((group) => group.rows);
    const continued = rows.filter((row) => row.continued);
    expect(continued.length).toBeGreaterThan(0);
    for (const row of continued) {
      const index = rows.indexOf(row);
      expect(rows[index - 1]?.auctionId).toBe(row.auctionId);
    }
  });

  test('머리의 공고 수는 사업장 줄이 아니라 공고를 센다', () => {
    const [, yesterday] = groups;
    const auctions = new Set(yesterday?.rows.map((row) => row.auctionId));
    expect(yesterday?.head.count).toBe(`${auctions.size}건`);
  });

  test('머리의 갈래 수는 공고 하나를 한 갈래로만 세어 합이 공고 수와 같다', () => {
    for (const group of groups) {
      const sum = group.head.summary
        .split(' · ')
        .filter((part) => part !== '')
        .reduce((total, part) => total + Number(part.split(' ').at(-1)), 0);
      expect(`${sum}건`).toBe(group.head.count);
    }
  });
});
