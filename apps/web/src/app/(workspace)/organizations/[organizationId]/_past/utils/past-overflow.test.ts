import { describe, expect, test } from 'bun:test';

import type { PastRow } from '@/app/(workspace)/organizations/[organizationId]/_utils/school-view';
import { overflowLines, overflowSentence } from './past-overflow';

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
    shownGapPp: gapPp,
    gapText: `+${gapPp}%p`,
    winnerName: null,
    winnerMine: false,
    winnerKey: null,
    recent: true,
    own: {},
    results: {}
  };
}

function withOwn(base: PastRow, gapPp: string): PastRow {
  return {
    ...base,
    own: { b1: { valueText: '88.100', gapPp, shownGapPp: gapPp, mark: null, below: false } }
  };
}

const rows = [
  row('1', 10, '0.0250'),
  row('2', 20, '0.4500'),
  row('3', 30, '3.5000'),
  withOwn(row('4', 40, '0.1000'), '0.5000')
];

describe('학교 지난 공고 그림의 넘는 공고 한 줄', () => {
  test('위 끝 +0.3%p를 넘게 낙찰된 공고를 기호 없이 뜻이 끊기지 않는 두 줄로 센다', () => {
    expect(overflowLines({ rows, from: 0, to: 100, top: 0.3, business: null })).toEqual([
      '하한선보다 0.3%p 넘게 낙찰된 2건은',
      '그림에 나오지 않아요'
    ]);
  });

  test('고른 사업장의 넣은 자리가 위 끝을 넘으면 업체 이름과 넣은 값 건수를 함께 말한다', () => {
    expect(
      overflowLines({
        rows,
        from: 0,
        to: 100,
        top: 0.3,
        business: { businessId: 'b1', name: '가야축산' }
      })
    ).toEqual([
      '하한선보다 0.3%p 넘게 낙찰된 2건과',
      '가야축산이 넣은 값 1건은 그림에 나오지 않아요'
    ]);
  });

  test('크게 보기에서 확대한 기간 밖 공고는 세지 않고 넘는 것이 없으면 줄을 비운다', () => {
    expect(overflowLines({ rows, from: 0, to: 15, top: 0.3, business: null })).toEqual([]);
  });
});

describe('낭독기가 읽는 위 끝 밖 문장', () => {
  test('보이는 줄과 같은 문장으로 낙찰 공고와 고른 사업장이 넣은 값을 함께 말한다', () => {
    expect(
      overflowSentence({
        rows,
        from: 0,
        to: 100,
        top: 0.3,
        business: { businessId: 'b1', name: '가야축산' }
      })
    ).toBe('하한선보다 0.3%p 넘게 낙찰된 2건과 가야축산이 넣은 값 1건은 그림에 나오지 않아요.');
  });

  test('보이는 기간에 넘는 것이 없으면 말하지 않는다', () => {
    expect(overflowSentence({ rows, from: 0, to: 15, top: 0.3, business: null })).toBeNull();
  });
});
