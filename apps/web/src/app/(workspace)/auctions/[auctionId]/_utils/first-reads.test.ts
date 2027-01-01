import { describe, expect, test } from 'bun:test';

import { auctionReads, valuedAuctionIds } from './first-reads';
import type { Notice } from './notice';

const AS_OF = '2027-01-01T03:00:00Z';
const OPENED_AT = '2026-12-24T01:00:00Z';
const notice = {
  auctionId: '7',
  organizationId: '31',
  openedAt: OPENED_AT,
  items: ['육류'],
  floorRate: null,
  awardMethodId: null,
  sido: null
} as unknown as Notice;

const roundsOf = (found: Notice, rosterOpen: boolean) =>
  auctionReads(found, AS_OF, rosterOpen).rounds?.query;

describe('공고 상세의 첫 읽기', () => {
  test('명단이 나오기 전에는 이 공고의 개찰보다 앞선 회차만 묻는다', () => {
    expect(roundsOf(notice, false)).toMatchObject({ before: OPENED_AT });
    expect(roundsOf(notice, false)).not.toHaveProperty('around');
  });

  test('명단이 나온 공고는 그 앞뒤의 회차를 함께 묻는다', () => {
    expect(roundsOf(notice, true)).toMatchObject({ around: OPENED_AT });
    expect(roundsOf(notice, true)).not.toHaveProperty('before');
  });

  test('개찰 시각을 모르면 시각 없이 묻는다', () => {
    const query = roundsOf({ ...notice, openedAt: null }, true);
    expect(query).not.toHaveProperty('around');
    expect(query).not.toHaveProperty('before');
  });
});

describe('기준 사업장의 최근 1년', () => {
  test('이번 달까지 열두 달이고, 이번 달은 한국 시각으로 정한다', () => {
    expect(auctionReads(notice, AS_OF, false).year).toEqual({
      fromMonth: '2026-02',
      throughMonth: '2027-01'
    });
    expect(auctionReads(notice, '2026-12-31T14:59:00Z', false).year.throughMonth).toBe('2026-12');
    expect(auctionReads(notice, '2026-12-31T15:00:00Z', false).year.throughMonth).toBe('2027-01');
  });
});

describe('방식별 값을 물을 공고', () => {
  const ids = Array.from({ length: 140 }, (_, index) => String(index + 1));

  test('명단이 나온 공고는 이 공고를 맨 앞에 두고, 개찰 전 공고는 뺀다', () => {
    expect(valuedAuctionIds('7', true, ['9', '8', '7'])).toEqual(['7', '9', '8']);
    expect(valuedAuctionIds('7', false, ['9', '8'])).toEqual(['9', '8']);
  });

  test('상한을 넘으면 이 공고에 가까운 회차를 남긴다', () => {
    const near = valuedAuctionIds('100', true, ids);
    expect(near).toHaveLength(100);
    expect(near[0]).toBe('100');
    expect(near).toContain('140');
    expect(near).toContain('41');
    expect(near).not.toContain('40');
    expect(valuedAuctionIds('3', true, ids)).not.toContain('101');
  });

  test('이 공고가 회차에 없으면 늦게 개찰한 회차부터 남긴다', () => {
    expect(valuedAuctionIds('900', true, ids).at(-1)).toBe('99');
    expect(valuedAuctionIds('900', false, ids).at(-1)).toBe('100');
  });
});
