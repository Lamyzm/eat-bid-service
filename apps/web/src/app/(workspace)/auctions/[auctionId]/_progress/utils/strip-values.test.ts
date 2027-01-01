import { describe, expect, test } from 'bun:test';

import type { OwnBusiness } from '@/app/(workspace)/auctions/[auctionId]/_utils/names';
import { cutRateOf } from '@/app/(workspace)/auctions/[auctionId]/_utils/rate';

import type {
  EatbidCell,
  MoneyRate,
  OwnValue
} from '@/app/(workspace)/auctions/[auctionId]/_utils/own-values';
import { headWords, offerFace, stripValues, valueCells } from './strip-values';

const money = (rate: string, amount: string): MoneyRate => ({
  rate: cutRateOf(rate),
  amount: `${amount}.00`
});
const offered = (rate: string, amount: string): EatbidCell => ({
  kind: 'value',
  value: money(rate, amount)
});
const NONE: EatbidCell = { kind: 'none', byFloorRate: true };
const own = (businessId: string, eatbid: EatbidCell, bid: MoneyRate | null = null): OwnValue => ({
  businessId,
  name: `${businessId}번 사업장`,
  bid,
  eatbid,
  gap: null
});
const faceOf = (value: OwnValue, more: Partial<Parameters<typeof offerFace>[0]> = {}) =>
  offerFace({ value, isMixed: false, biddable: true, floorRate: '90', ...more });

/** 아직 넣을 수 있는 공고다. */
const OPEN = { biddable: true, isOver: false };

describe('고른 사업장의 큰 값', () => {
  test('넣지 않았으면 추천이 서고 복사하는 금액도 추천이다', () => {
    expect(faceOf(own('1', offered('90.8399', '5159656')))).toEqual({
      head: 'eatbid 추천',
      main: { kind: 'value', text: '90.839%', isOffer: false },
      amount: '5,159,656원',
      reason: null,
      copy: { digits: '5159656', text: '5,159,656원' },
      below: null
    });
  });

  test('다르게 넣었으면 넣은 값이 크게 서고 추천은 아래 줄에, 복사는 추천 금액이다', () => {
    expect(
      faceOf(own('1', offered('90.839', '5159656'), money('90.812', '5158122')), { isMixed: true })
    ).toEqual({
      head: '넣은 값',
      main: { kind: 'value', text: '90.812%', isOffer: false },
      amount: '5,158,122원',
      reason: null,
      copy: { digits: '5159656', text: '5,159,656원' },
      below: { kind: 'offer', percent: '90.839%', amount: '5,159,656원' }
    });
  });

  test('추천대로 넣어 금액이 같으면 끝자리가 달라도 같은 값이다', () => {
    const face = faceOf(own('1', offered('90.8399', '5159656'), money('90.8401', '5159656')));
    expect(face.below).toEqual({ kind: 'note', text: '추천과 같은 값' });
  });

  test('하한율 때문에 값이 없는 공고는 까닭을 적고, 넣었으면 넣은 값 아래에 적는다', () => {
    const empty = faceOf(own('1', NONE), { floorRate: '88' });
    expect(empty).toMatchObject({
      main: { kind: 'word', text: '값 없음' },
      reason: '하한율 88% 공고는 값이 없어요',
      copy: null
    });
    const entered = faceOf(own('1', NONE, money('88.204', '1000')), { floorRate: '88' });
    expect(entered).toMatchObject({
      main: { kind: 'value', text: '88.204%' },
      reason: null,
      below: { kind: 'note', text: '하한율 88% 공고는 값이 없어요' }
    });
  });

  test('이용권이 없거나 계산 전이면 그 말이 서고, 넣은 값이 있으면 아래 줄이 말한다', () => {
    expect(faceOf(own('1', { kind: 'locked' })).main).toEqual({
      kind: 'word',
      text: '이용권 없음'
    });
    expect(faceOf(own('1', { kind: 'not-computed' })).main).toEqual({
      kind: 'word',
      text: '계산 전'
    });
    expect(faceOf(own('1', { kind: 'locked' }, money('90.1', '1000'))).below).toEqual({
      kind: 'note',
      text: '이용권이 있으면 추천을 볼 수 있어요'
    });
    expect(faceOf(own('1', { kind: 'not-computed' }, money('90.1', '1000'))).below).toEqual({
      kind: 'note',
      text: '추천은 아직 계산 전이에요'
    });
  });

  test('마감이 지났으면 복사를 두지 않는다', () => {
    expect(faceOf(own('1', offered('90.1', '1000')), { biddable: false }).copy).toBeNull();
  });
});

describe('사업장마다의 칸', () => {
  test('넣은 곳이 없으면 값마다 추천이라 적지 않는다', () => {
    const [cell] = valueCells([own('1', offered('90.1', '1000'))], OPEN);
    expect(cell).toMatchObject({ main: { kind: 'value', text: '90.100' }, note: null });
  });

  test('결과가 나온 공고는 넣은 곳이 없어도 추천에 제 색을 입히고, 말은 제목이 한 번만 한다', () => {
    const rows = [own('1', offered('90.1', '1000')), own('2', NONE)];
    const cells = valueCells(rows, { biddable: false, isOver: true });
    expect(cells.map(({ note }) => note)).toEqual([{ text: null, tone: 'offer' }, null]);
    expect(headWords(rows, true)).toEqual([{ text: 'eatbid 추천', isOffer: true }]);
  });

  test('섞여 있으면 칸마다 넣음과 추천을 적고, 다르게 넣은 곳에만 추천을 곁에 둔다', () => {
    const cells = valueCells(
      [
        own('1', offered('90.1', '1000'), money('90.1', '1000')),
        own('2', offered('90.2', '2000'), money('90.3', '3000')),
        own('3', offered('90.4', '4000'))
      ],
      OPEN
    );
    expect(cells.map(({ note, suggested }) => [note?.text, suggested])).toEqual([
      ['넣음', null],
      ['넣음', '90.200'],
      ['추천', null]
    ]);
    expect(cells.map(({ copy }) => copy?.digits)).toEqual(['1000', '2000', '4000']);
  });
});

test('제목 옆의 말은 칸에 보이는 숫자만 말한다', () => {
  const text = (rows: readonly OwnValue[]) => headWords(rows, false).map((word) => word.text);
  const value = offered('90.1', '1000');
  expect(text([own('1', value)])).toEqual(['eatbid 추천']);
  expect(text([own('1', value, money('90.1', '1000'))])).toEqual(['넣은 값', '추천']);
  expect(text([own('1', NONE, money('88.1', '1000'))])).toEqual(['넣은 값']);
  expect(text([own('1', NONE), own('2', { kind: 'not-computed' })])).toEqual([]);
});

test('사업장은 등록한 차례로 서고 응답에 없는 곳도 빈 칸으로 남는다', () => {
  const businesses = ['1', '2', '3'].map((businessId) => ({
    businessId,
    name: `${businessId}번 사업장`,
    supplierPartyId: null
  })) satisfies readonly OwnBusiness[];
  const { cells, entered, offer } = stripValues({
    values: [
      own('3', offered('90.3', '3000'), money('90.3', '3000')),
      own('1', offered('90.1', '1000'))
    ],
    businesses,
    standingId: '1',
    ...OPEN,
    floorRate: '90'
  });
  expect(cells.map(({ businessId, main }) => [businessId, main.kind])).toEqual([
    ['1', 'value'],
    ['2', 'none'],
    ['3', 'value']
  ]);
  expect(entered).toBe(1);
  expect(offer?.main).toEqual({ kind: 'value', text: '90.100%', isOffer: true });
});
