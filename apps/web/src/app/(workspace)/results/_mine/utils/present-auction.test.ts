import { describe, expect, test } from 'bun:test';

import { myLedgerRows } from '@/app/(workspace)/results/__fixtures__/my-results';

import { presentAuctions, type AuctionView } from './present-auction';

const businesses = ['101', '102', '103', '104', '105', '106', '107', '108', '109', '110'];
const rows = myLedgerRows(businesses);
const name = (businessId: string) => `사업장 ${businessId}`;
const auctions = presentAuctions(rows, name);
const pick = (predicate: (auction: AuctionView) => boolean) => {
  const found = auctions.find(predicate);
  if (found === undefined) throw new Error('표본 공고가 있어야 한다.');
  return found;
};

describe('결과 공고 한 줄 표시', () => {
  test('같은 공고의 사업장 줄은 공고 하나로 모이고 차례는 서버 장부 그대로다', () => {
    expect(new Set(auctions.map((auction) => auction.key)).size).toBe(auctions.length);
    expect(auctions.reduce((sum, auction) => sum + auction.businesses.length, 0)).toBe(rows.length);
    expect(auctions[0]?.auctionId).toBe(rows[0]?.auctionId);
    expect(pick((auction) => auction.businesses.length === 6).businesses).toHaveLength(6);
  });

  test('공고 표지는 넣은 사업장 결과 중 가장 좋은 것이다', () => {
    const mixed = pick(
      (auction) => new Set(auction.businesses.map((line) => line.result)).size > 1
    );
    expect(mixed.result).toBe(
      mixed.businesses.map((line) => line.result).includes('won') ? 'won' : 'above-floor'
    );
  });

  test('하한 위 사업장은 낙찰과 차이를, 하한미달 사업장은 하한보다 아래를 부호와 함께 낸다', () => {
    const above = pick((auction) =>
      auction.businesses.some((line) => line.result === 'above-floor' && line.gap !== null)
    );
    const line = above.businesses.find((entry) => entry.result === 'above-floor');
    expect(line?.gap).toMatchObject({ kind: 'winning' });
    expect(line?.gap?.text).toMatch(/^[+−]0\.\d{3}%p$/);
    const below = pick((auction) =>
      auction.businesses.some((entry) => entry.result === 'below-floor')
    ).businesses.find((entry) => entry.result === 'below-floor');
    expect(below?.gap).toMatchObject({ kind: 'floor' });
    expect(below?.gap?.text).toMatch(/^0\.\d{3}%p$/);
  });

  test('내 사업장이 딴 공고는 낙찰 업체 자리에 그 사업장 이름을 둔다', () => {
    const won = pick((auction) => auction.result === 'won');
    const winner = won.businesses.find((line) => line.result === 'won');
    expect(won.facts.winner).toBe(winner?.name ?? '');
  });

  test('명단 대기 공고는 하한선·참여·낙찰 값을 모르고 그 까닭이 명단 대기다', () => {
    const waiting = pick((auction) => auction.result === 'roster-pending');
    expect(waiting.facts).toMatchObject({ floor: null, bidders: null, winner: null });
    expect(waiting.winning).toBeNull();
    expect(waiting.missingWhy).toBe('명단 대기');
    expect(waiting.businesses[0]?.mine).toBe('–');
  });

  test('기초금액은 만 원으로 반올림하고 하한율은 뒤 0을 뗀다', () => {
    const first = auctions[0] as AuctionView;
    expect(first.facts.base).toEqual({ short: '1,200만 원', full: '12,000,000원' });
    expect(first.facts.floorRate).toBe('90%');
  });

  test('그때 보인 값이 있으면 같게·다르게를, 이용권 밖이면 까닭만 낸다', () => {
    const lines = auctions.flatMap((auction) => auction.businesses);
    const valued = lines.find(
      (line) => line.thenValue.kind === 'value' && line.thenValue.compare !== null
    );
    expect(valued?.thenValue).toMatchObject({ kind: 'value' });
    const none = lines.find((line) => line.thenValue.kind === 'none');
    expect(none?.thenValue).toEqual({ kind: 'none', reason: '그때는 이용권이 없어서 값이 없어요' });
  });

  test('그때 값의 넷째 자리는 eaT 칸 옆 표시처럼 버리고 견준다 — 그 값을 그대로 넣었으면 같게 넣음이다(#1058)', () => {
    const base = rows.find((row) => row.eatbid.state === 'value' && row.own?.value != null);
    if (
      base === undefined ||
      base.eatbid.state !== 'value' ||
      base.own === null ||
      base.own.value === null
    )
      throw new Error('표본 줄이 있어야 한다.');
    const shownValue = base.eatbid.value;
    const ownBid = base.own;
    const ownValue = base.own.value;
    const thenOf = (shown: string, own: string) =>
      presentAuctions(
        [
          {
            ...base,
            eatbid: {
              state: 'value',
              modelVersion: '207040fa1412',
              value: { ...shownValue, rate: { ...shownValue.rate, value: shown } }
            },
            own: { ...ownBid, value: { ...ownValue, rate: { ...ownValue.rate, value: own } } }
          }
        ],
        name
      )[0]?.businesses[0]?.thenValue;
    // eaT는 88.5859를 88.585로 보인다. 넣은 투찰률 88.585와 같다.
    expect(thenOf('88.5859', '88.585')).toEqual({
      kind: 'value',
      rate: '88.585%',
      compare: { kind: 'same' }
    });
    expect(thenOf('88.5859', '88.586')).toEqual({
      kind: 'value',
      rate: '88.585%',
      compare: { kind: 'different', gap: '+0.001%p' }
    });
    expect(thenOf('88.5859', '88.584')).toEqual({
      kind: 'value',
      rate: '88.585%',
      compare: { kind: 'different', gap: '−0.001%p' }
    });
  });
});
