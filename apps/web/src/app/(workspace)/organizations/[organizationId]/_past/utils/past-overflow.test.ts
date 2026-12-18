import { describe, expect, test } from 'bun:test';

import type { PastRow } from '@/app/(workspace)/organizations/[organizationId]/_utils/school-view';
import { overflowLine } from './past-overflow';

function row(id: string, at: number, gapPp: string, dateText = `d${at}`): PastRow {
  return {
    auctionId: id,
    href: `/auctions/${id}` as PastRow['href'],
    at,
    dateText,
    title: '공고',
    bidNo: null,
    base: 10_000_000,
    baseText: '10,000,000원',
    bidders: 10,
    biddersText: '10곳',
    floorRate: '87.745',
    outcome: 'awarded',
    winningText: '88.000%',
    floorText: '87.745%',
    gapPp,
    gapText: `+${gapPp}%p`,
    winnerName: null,
    winnerMine: false,
    recent: true,
    own: {},
    results: {}
  };
}

function withOwn(base: PastRow, gapPp: string): PastRow {
  return { ...base, own: { b1: { valueText: '88.100', gapPp, mark: null, below: false } } };
}

const rows = [
  row('1', 10, '0.0250'),
  row('2', 20, '0.4500'),
  row('3', 30, '3.5000'),
  withOwn(row('4', 40, '0.1000'), '0.5000')
];

describe('학교 지난 공고 그림의 넘는 공고 한 줄', () => {
  test('위 끝 +0.3%p를 넘는 낙찰 공고를 ▲와 건수로 센다', () => {
    expect(overflowLine({ rows, from: 0, to: 100, top: 0.3, business: null })).toBe(
      '▲ +0.3%p 넘는 공고 2건'
    );
  });

  test('고른 사업장의 넣은 자리가 위 끝을 넘으면 업체 이름과 함께 덧붙인다', () => {
    expect(
      overflowLine({
        rows,
        from: 0,
        to: 100,
        top: 0.3,
        business: { businessId: 'b1', name: '가야축산' }
      })
    ).toBe('▲ +0.3%p 넘는 공고 2건 · 가야축산 값 1건은 위 끝 밖');
  });

  test('크게 보기에서 확대한 기간 밖 공고는 세지 않고 없으면 없다고 말한다', () => {
    expect(overflowLine({ rows, from: 0, to: 15, top: 0.3, business: null })).toBe(
      '+0.3%p 넘는 공고 없음'
    );
  });
});
