import { describe, expect, test } from 'bun:test';

import { gapOf, rateOf } from '@/app/(workspace)/auctions/[auctionId]/_utils/rate';

import type {
  EatbidCell,
  OwnValue
} from '@/app/(workspace)/auctions/[auctionId]/_utils/own-values';
import { placeMarks, valueSheet } from './value-sheet';

const money = (value: string, amount = '8841000') => ({ rate: rateOf(value), amount });
const offer = (value: string, amount?: string): EatbidCell => ({
  kind: 'value',
  value: money(value, amount)
});
const own = (
  businessId: string,
  bid: OwnValue['bid'],
  eatbid: EatbidCell = { kind: 'none', byFloorRate: true }
): OwnValue => ({
  businessId,
  name: `사업장 ${businessId}`,
  bid,
  eatbid,
  gap: bid !== null && eatbid.kind === 'value' ? gapOf(bid.rate, eatbid.value.rate) : null
});

describe('펼친 파란 칸의 사업장 표', () => {
  test('마감 전에는 추천 금액을 숫자만 복사하게 주고, 마감 뒤에는 복사를 두지 않는다', () => {
    const rows = [own('1', null, offer('89.804'))];
    expect(valueSheet(rows, true)).toMatchObject({
      hasOffer: true,
      hasCopy: true,
      rows: [{ offer: { kind: 'value', percent: '89.804%', digits: '8841000' } }]
    });
    expect(valueSheet(rows, false)).toMatchObject({
      hasCopy: false,
      rows: [{ offer: { digits: null } }]
    });
  });

  test('넣은 값이 추천과 같으면 같은 값이라고 적고 다르면 차이를 적는다', () => {
    const { rows } = valueSheet(
      [
        own('1', money('89.804'), offer('89.804')),
        own('2', money('89.910', '8851000'), offer('89.804')),
        own('3', null, offer('89.804'))
      ],
      true
    );
    expect(rows[0]?.gap).toBe('같은 값');
    expect(rows[1]?.gap).toContain('0.106');
    expect(rows[2]?.gap).toBeNull();
  });

  test('적힌 %가 같아도 금액이 다르면 금액의 차이를 적고, 금액이 같으면 %의 끝자리가 달라도 같은 값이다', () => {
    const gapTextOf = (bid: OwnValue['bid']) =>
      valueSheet([own('1', bid, offer('89.8041', '8841000'))], true).rows[0]?.gap;
    expect(gapTextOf(money('89.8049', '8841080'))).toBe('+80원');
    expect(gapTextOf(money('89.8041', '8840997'))).toBe('−3원');
    expect(gapTextOf(money('89.8042', '8841000'))).toBe('같은 값');
  });

  test('추천이 하나도 없는 공고는 추천 열과 복사를 두지 않는다', () => {
    expect(valueSheet([own('1', money('88.2')), own('2', null)], true)).toMatchObject({
      hasOffer: false,
      hasCopy: false,
      isLocked: false
    });
    expect(valueSheet([own('1', null, { kind: 'locked' })], true).isLocked).toBe(true);
  });
});

describe('그림에 찍을 이번 값', () => {
  test('넣은 사업장은 넣은 값, 아니면 추천을 찍고 둘 다 없으면 찍지 않는다', () => {
    const marks = placeMarks([
      own('1', money('89.9'), offer('89.804')),
      own('2', null, offer('89.804')),
      own('3', null, { kind: 'locked' })
    ]);
    expect(marks.map(({ key, rate, isOffer }) => [key, rate.text, isOffer])).toEqual([
      ['1', '89.9', false],
      ['2', '89.804', true]
    ]);
  });
});
