import { expect, test } from 'bun:test';

import { choosePairs, compareAnswers, countLists, gapText, measureValues, modelNamesIn, percentText, rateUnits } from './count.mjs';

const notice = (id: string, { items = ['농산물'], area = '15004' as string | null, closesAt = '2027-01-05T01:00:00Z' } = {}): [string, object] => [
  id, { id, items, closesAt, eligibilityAreas: area === null ? null : [{ code: area, label: '가상도/예시시' }] },
];
const value = (won: string, rate: string, method = '가') => ({ state: 'value', method, position: { amount: { currency: 'KRW', amount: `${won}.00` }, baseRelativeRate: { value: rate, unit: 'percentage-point' } } });
const row = (auctionId: string, ...cells: readonly { state: string }[]): [string, object] => [auctionId, { auctionId, businesses: cells.map((cell, index) => ({ businessId: String(index + 1), cell })) }];
const seat = { areaCodes: ['15004'], items: new Set(['농산물']) };

test('처음 목록에서 값이 나온 공고와 값이 없는 까닭을 센다', () => {
  const notices = new Map([notice('11'), notice('12'), notice('13', { items: ['축산물'] })]);
  const values = new Map([row('11', value('900', '90.0000')), row('12', { state: 'floor-rate-excluded' }), row('13', { state: 'not-offered' })]);
  const { first, mainItem, items } = countLists({ shownIds: ['11', '12', '13'], notices, values, seat });
  expect(first).toEqual({ total: 3, valued: 1, reasons: [['floor-rate-excluded', 1], ['not-offered', 1]] });
  expect(mainItem).toBe(2);
  expect(items).toEqual([['농산물', 2], ['축산물', 1]]);
});

test('목록의 마지막 공고보다 먼저 마감하는데 없는 공고만 빠진 것으로 센다', () => {
  const notices = new Map([notice('11', { closesAt: '2027-01-04T01:00:00Z' }), notice('12', { closesAt: '2027-01-05T01:00:00Z' }), notice('13', { closesAt: '2027-01-06T01:00:00Z' }), notice('14', { closesAt: '2027-01-07T01:00:00Z' })]);
  const { missingFromFirst, afterFirst } = countLists({ shownIds: ['11', '13'], notices, values: new Map(), seat });
  expect(missingFromFirst).toEqual(['12']);
  expect(afterFirst).toBe(1);
});

test('자리의 값은 지역으로만 센다. 다른 품목과 도 전체 공고도 자리 안이다', () => {
  const notices = new Map([notice('11'), notice('12', { items: ['축산물'] }), notice('13', { area: '15000' })]);
  const values = new Map([row('11', value('900', '90.0000')), row('12', value('901', '90.1000')), row('13', { state: 'not-computed' })]);
  const { seat: inSeat, valuedOutsideSeat, missingFromFirst } = countLists({ shownIds: ['11', '13'], notices, values, seat });
  expect(inSeat).toEqual({ total: 3, valued: 2, reasons: [['not-computed', 1]] });
  expect(valuedOutsideSeat).toEqual([]);
  expect(missingFromFirst).toEqual([]);
});

test('참가 지역을 모르는 공고는 자리 안으로 세지 않고, 자리 밖의 값은 따로 적는다', () => {
  const notices = new Map([notice('11', { area: null }), notice('12', { area: '15005' })]);
  const { seat: inSeat, valuedOutsideSeat } = countLists({ shownIds: ['11', '12'], notices, values: new Map([row('12', value('900', '90.0000'))]), seat });
  expect(inSeat.total).toBe(0);
  expect(valuedOutsideSeat).toEqual(['12']);
});

test('한 공고에서 사업장들이 같은 금액을 받으면 겹친 공고로 센다', () => {
  const measured = measureValues(new Map([
    row('11', value('900', '90.0000'), value('900', '90.0000')),
    row('12', value('901', '90.1000'), value('902', '90.1004')),
    row('13', value('903', '90.3000'), { state: 'floor-rate-excluded' }),
  ]));
  expect(measured).toMatchObject({ count: 5, lowest: 900_000, highest: 903_000, mostCommon: { rate: 900_000, count: 2 }, comparedNotices: 2, sameAmountNotices: ['11'], closestGap: 0 });
});

test('값이 하나도 없으면 범위를 지어내지 않는다', () => expect(measureValues(new Map([row('11', { state: 'not-computed' })]))).toBe(null));

test('%는 화면처럼 셋째 자리에서 버리고, 차이는 버리지 않는다', () => {
  expect(percentText(rateUnits('88.4639'))).toBe('88.463%');
  expect(gapText(4)).toBe('0.0004%p');
  expect(() => rateUnits('88.46')).toThrow();
});

test('목록, 상세, 확장의 금액과 %가 모두 같아야 같은 답이다', () => {
  const cell = value('3503135', '88.4639');
  const panel = { state: 'value', reason: null, percent: '88.463%', won: '3,503,135원' };
  expect(compareAnswers({ list: cell, detail: cell, panel }).same).toBe(true);
  expect(compareAnswers({ list: cell, detail: value('3503136', '88.4639'), panel })).toEqual({ same: false, answers: { list: '3503135원', detail: '3503136원', panel: '3503135원' } });
  expect(compareAnswers({ list: cell, detail: cell, panel: { ...panel, percent: '88.464%' } }).same).toBe(false);
  expect(compareAnswers({ list: cell, detail: undefined, panel }).same).toBe(false);
});

test('값이 없을 때는 확장이 같은 까닭을 말해야 같은 답이다', () => {
  const cell = { state: 'not-computed' };
  const panel = (reason: string) => ({ state: 'no-value', reason, percent: null, won: null });
  expect(compareAnswers({ list: cell, detail: cell, panel: panel('value.not-yet') }).same).toBe(true);
  expect(compareAnswers({ list: cell, detail: cell, panel: panel('value.pass-ended') }).same).toBe(false);
});

test('확장으로 볼 공고는 목록 전체에서 고르고 사업장을 돌려 가며 맞춘다', () => {
  const shownIds = ['1', '2', '3', '4', '5', '6'];
  const values = new Map([
    ...['1', '2', '3', '4'].map((id) => row(id, value('900', '90.0000'), value('901', '90.1000'))),
    row('5', { state: 'not-computed' }, { state: 'not-computed' }),
    row('6', { state: 'not-computed' }, { state: 'not-computed' }),
  ]);
  expect(choosePairs({ shownIds, values, limit: 2 })).toEqual([{ auctionId: '1', businessId: '1' }, { auctionId: '3', businessId: '2' }, { auctionId: '5', businessId: '1' }]);
});

test('값 방식의 이름은 다른 글자와 붙어 있으면 세지 않는다', () => {
  expect(modelNamesIn('K2가 낸 값, (B0) 그리고 AK2B')).toEqual(['B0']);
  expect(modelNamesIn('K2 추천, V6, K2')).toEqual(['K2', 'V6']);
});
