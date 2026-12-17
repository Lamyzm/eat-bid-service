import { describe, expect, test } from 'bun:test';

import type { RosterEntry } from '@/app/(workspace)/auctions/[auctionId]/_utils/auction-outcome';
import { presentFloorSpread } from './present-floor-spread';
import { presentRoster } from './present-roster';

const businesses = [{ businessId: '7', number: 1, name: '사업장 1', supplierPartyId: '70' }];

function entry(
  key: string,
  rate: string,
  state: RosterEntry['state'],
  supplierPartyId = `p${key}`
): RosterEntry {
  return { key, rank: Number(key), supplierPartyId, name: `업체 ${key}`, rate, state };
}

const entries = [
  entry('1', '90.0480', 'won'),
  entry('2', '90.3020', 'above', '70'),
  entry('3', '89.9000', 'below')
];

describe('명단 표 표시 모델', () => {
  const view = presentRoster({
    entries,
    businesses,
    baseAmount: '15858160.00',
    floor: '90.0170',
    winning: '90.0480'
  });

  test('하한미달 줄은 따로 접고 머리 줄이 셋을 센다', () => {
    expect(view.above.map((row) => row.key)).toEqual(['1', '2']);
    expect(view.below.map((row) => row.key)).toEqual(['3']);
    expect(view.summaryText).toBe('참여 3곳 · 하한 위 2곳 · 하한미달 1곳');
  });

  test('내 사업장 줄은 원본 업체 id로 잇고 계정 이름과 표지를 단다', () => {
    const mine = view.above[1];
    expect(mine?.mine).toBe(true);
    expect(mine?.name).toBe('사업장 1');
    expect(mine?.gapText).toBe('+0.254%p');
    expect(view.above[0]?.gapText).toBe('–');
  });

  test('빼기는 U+2212로 쓴다', () => {
    expect(view.below[0]?.gapText).toBe('−0.148%p');
  });
});

describe('하한선 둘레 분포', () => {
  const view = presentFloorSpread({ entries, floor: '90.0170', businesses });

  test('칸은 0.02%p씩 서른다섯 칸이고 범위 밖 값은 막대 대신 건수로 센다', () => {
    expect(view.bins).toHaveLength(35);
    expect(view.bins.reduce((sum, bin) => sum + bin.count, 0)).toBe(2);
    expect(view.outsideText).toBe('범위 밖 · −0.100%p 아래 1곳');
  });

  test('내 사업장 자리는 하한 위 몇 곳 중 몇 번째로 말한다', () => {
    expect(view.stats.at(-1)).toEqual({ term: '사업장 1 자리', detail: '하한 위 2곳 중 2번째' });
  });
});
