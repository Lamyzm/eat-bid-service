import { describe, expect, test } from 'bun:test';

import type { OwnBusiness } from '@/app/(workspace)/auctions/[auctionId]/_utils/names';
import type { MoneyRate, OwnValue } from '@/app/(workspace)/auctions/[auctionId]/_utils/own-values';
import { cutRateOf } from '@/app/(workspace)/auctions/[auctionId]/_utils/rate';
import type { Round } from '@/app/(workspace)/auctions/[auctionId]/_utils/round';

import { drawNow, nowColumn, nowSpan, sharesItem, spokenNow, type NowColumn } from './now-column';
import { nowCellOf } from './past-cells';
import type { PastLine } from './past-lines';
import { pastScale } from './past-scale';
import { nowTags } from './past-tags';

const money = (rate: string, amount = '1000'): MoneyRate => ({ rate: cutRateOf(rate), amount });
const valueOf = (businessId: string, bid: MoneyRate | null, offer: MoneyRate | null): OwnValue => ({
  businessId,
  name: `업체 ${businessId}`,
  bid,
  eatbid: offer === null ? { kind: 'locked' } : { kind: 'value', value: offer },
  gap: null
});
const businesses = ['1', '2', '3', '4'].map(
  (businessId) => ({ businessId, supplierPartyId: `p${businessId}` }) as OwnBusiness
);
const columnOf = (values: readonly OwnValue[], opened = false) =>
  nowColumn({
    auctionId: '9',
    values,
    businesses,
    standingId: '1',
    monthDay: '1월 4일',
    opened
  });
/** 끈 줄을 뺀 이번 열이다. */
const drawnBut = (now: NowColumn, ...off: readonly string[]) =>
  drawNow(now, {
    isOn: (key) => !off.includes(key),
    isOwnOn: (party) => !off.includes(party ?? '')
  });
const keysOf = (values: readonly OwnValue[], ...off: readonly string[]) =>
  drawnBut(columnOf(values), ...off).marks.map(({ key }) => key);
const lineOf = (key: string, kind: PastLine['kind'] = 'value') => ({ key, kind }) as PastLine;

describe('지난 낙찰의 이번 열', () => {
  test('넣은 값과 추천이 같으면 넣은 값 하나만 세우고 다르면 둘 다 세운다', () => {
    expect(keysOf([valueOf('1', money('88.6391'), money('88.6399'))])).toEqual(['mine']);
    expect(keysOf([valueOf('1', money('88.639'), money('88.139', '900'))])).toEqual([
      'mine',
      'eatbid'
    ]);
    expect(keysOf([valueOf('1', null, money('88.139'))])).toEqual(['eatbid']);
  });

  test('다른 사업장은 넣은 값을 먼저 세우고 볼 수 없는 값은 세지 않는다', () => {
    const now = columnOf([
      valueOf('1', null, money('88.1')),
      valueOf('2', money('89.0'), money('88.2')),
      valueOf('3', null, money('88.3')),
      valueOf('4', null, null)
    ]);
    expect(now.others.map(({ party, kind }) => [party, kind])).toEqual([
      ['p2', 'own'],
      ['p3', 'eatbid']
    ]);
    expect(now.note).toBe('3곳 값');
  });

  test('값이 한 곳뿐이면 개찰 전이라고 적고, 명단을 기다리는 동안은 적지 않는다', () => {
    expect(columnOf([valueOf('1', null, money('88.1'))]).note).toBe('개찰 전');
    expect(columnOf([valueOf('1', null, null)], true).note).toBeNull();
  });

  test('추천 줄을 끄면 다른 사업장의 추천도 꺼지고 넣은 값은 남는다', () => {
    const now = columnOf([
      valueOf('1', money('88.639'), money('88.139', '900')),
      valueOf('2', money('89.0'), null),
      valueOf('3', null, money('88.3'))
    ]);
    const off = drawnBut(now, 'eatbid');
    expect(off.marks.map(({ key }) => key)).toEqual(['mine']);
    expect(off.others.map(({ kind }) => kind)).toEqual(['own']);
  });

  test('추천대로 넣은 사업장은 넣은 값 줄을 꺼도 추천이 남는다', () => {
    const followed = [valueOf('1', money('88.639'), money('88.639'))];
    expect(keysOf(followed, 'mine')).toEqual(['eatbid']);
    expect(keysOf(followed, 'eatbid')).toEqual(['mine']);
    expect(keysOf(followed, 'mine', 'eatbid')).toEqual([]);
  });

  test('다른 사업장의 줄을 끄면 그 사업장이 넣은 값만 꺼진다', () => {
    const now = columnOf([
      valueOf('1', null, money('88.1')),
      valueOf('2', money('89.0'), null),
      valueOf('3', money('89.1'), null),
      valueOf('4', null, money('88.3'))
    ]);
    expect(drawnBut(now, 'p2').others.map(({ party }) => party)).toEqual(['p3', 'p4']);
  });

  test('축은 추천을 모두 담고, 자릿수를 빠뜨린 넣은 값은 세모로 가리킨다', () => {
    const now = columnOf([
      valueOf('1', money('8.8'), money('91.4', '900')),
      valueOf('2', null, money('87.1'))
    ]);
    const round = { floor: cutRateOf('89'), win: { rate: cutRateOf('89.2') } } as Round;
    const scale = pastScale({ rounds: [round], height: 400, also: nowSpan(now) });
    expect([now.eatbid, now.others[0]?.rate].map((rate) => scale.placeNow(rate!)?.beyond)).toEqual([
      null,
      null
    ]);
    expect(scale.placeNow(now.mine!)?.beyond).toBe('down');
    expect(nowTags({ scale, now: drawnBut(now) }).map(({ text }) => text)).toEqual([
      '91.400',
      '8.800'
    ]);
  });

  test('다른 품목의 지난 공고를 보고 있으면 이번 값을 견주지 않는다', () => {
    expect(sharesItem([], ['육류'])).toBe(true);
    expect(sharesItem(['육류', '농산물'], ['육류'])).toBe(true);
    expect(sharesItem(['농산물'], ['육류'])).toBe(false);
  });

  test('품목을 모르는 공고는 품목 모름을 골랐을 때 이번 값을 세운다', () => {
    expect(sharesItem(['unknown'], [])).toBe(true);
    expect(sharesItem(['육류'], [])).toBe(false);
  });

  test('읽어 주는 글은 사업장 이름과 값을 말한다', () => {
    expect(spokenNow(columnOf([valueOf('1', money('88.639'), money('88.139', '900'))]))).toBe(
      '1월 4일 이번 공고, 업체 1 넣은 값 88.639%, eatbid 추천 88.139%'
    );
  });
});

describe('값 표의 이번 열', () => {
  const now = columnOf([
    valueOf('1', null, money('88.139')),
    valueOf('2', money('89.0'), null),
    valueOf('3', null, money('88.3'))
  ]);
  const textOf = (line: PastLine, offset = false) => nowCellOf(line, now, offset).text;

  test('넣지 않은 값은 –, 아직 없는 낙찰값과 하한은 빈칸이다', () => {
    expect(['mine', 'eatbid', 'own-p2', 'own-p3'].map((key) => textOf(lineOf(key)))).toEqual([
      '–',
      '88.139',
      '89.000',
      '–'
    ]);
    expect(['won', 'floor', 'region'].map((key) => textOf(lineOf(key)))).toEqual(['', '', '']);
  });

  test('다른 내 사업장은 실제로 넣은 곳만 센다', () => {
    expect(textOf(lineOf('group', 'group'))).toBe('1곳');
  });

  test('하한과의 차이를 볼 때는 하한을 몰라 –로 적는다', () => {
    expect(textOf(lineOf('eatbid'), true)).toBe('–');
  });
});
