import { describe, expect, test } from 'bun:test';

import type { AuctionRostersV1Response } from '@eatbid/contracts/api/v1/auctions';

import type { OwnBusiness } from './names';
import { presentRoster } from './roster';

const businesses = [
  { businessId: '1', name: '우리', supplierPartyId: 'a' }
] as unknown as readonly OwnBusiness[];
const rosterOf = (...rows: readonly (readonly [string, string | null, boolean?])[]) =>
  ({
    rosters: [
      {
        state: 'observed',
        rows: rows.map(([supplierPartyId, value, belowFloor]) => ({
          supplierPartyId,
          name: supplierPartyId,
          amount: null,
          rate: value === null ? null : { value },
          belowFloor
        }))
      }
    ]
  }) as unknown as AuctionRostersV1Response;
type Opened = Parameters<typeof presentRoster>[1];
const openedOf = (outcome: unknown, result = 'above-floor') =>
  ({
    state: 'opened',
    floor: { rate: { value: '88.0000' } },
    outcome,
    rows: [{ businessId: '1', result }]
  }) as unknown as Opened;
const awarded = (value: string | null) => ({
  state: 'awarded',
  winning: value === null ? null : { rate: { value } }
});
const wonOf = (...input: Parameters<typeof presentRoster>) =>
  presentRoster(...input)
    .filter(({ won }) => won)
    .map(({ party, rate }) => `${party} ${rate.text}`);

describe('이 공고의 명단', () => {
  const roster = rosterOf(['c', '88.4'], ['a', '88.2'], ['b', '87.9'], ['c', '88.6'], ['d', null]);

  test('값이 낮은 차례로 서고 하한 이상만 업체 단위로 등수를 센다', () => {
    const rows = presentRoster(roster, openedOf(awarded('88.4000')), businesses);
    expect(rows.map(({ party, place }) => [party, place])).toEqual([
      ['b', null],
      ['a', 1],
      ['c', 2],
      ['c', 2]
    ]);
    expect(rows.find(({ party }) => party === 'a')?.businessId).toBe('1');
  });

  test('낙찰은 1등이 아니라 낙찰값을 넣은 업체에 한 줄만 붙는다', () => {
    expect(wonOf(roster, openedOf(awarded('88.4000')), businesses)).toEqual(['c 88.4']);
  });

  test('낙찰값과 같은 값을 넣은 업체가 둘이면 내 사업장의 결과로만 안다', () => {
    const same = rosterOf(['a', '88.4'], ['c', '88.4']);
    expect(wonOf(same, openedOf(awarded('88.4000')), businesses)).toEqual([]);
    expect(wonOf(same, openedOf(awarded('88.4000'), 'won'), businesses)).toEqual(['a 88.4']);
  });

  test('하한을 모르면 가장 낮은 값도 등수나 하한미달로 말하지 않는다', () => {
    const blind = { ...openedOf({ state: 'failed' }, 'unknown'), floor: null } as Opened;
    expect(
      presentRoster(roster, blind, businesses).every(({ place, low }) => place === null && !low)
    ).toBe(true);
  });

  test('%가 하한과 같아도 서버가 하한미달이라 한 줄은 하한미달이고 등수와 낙찰에서 빠진다', () => {
    const short = rosterOf(['c', '88.0000', false], ['b', '88.0000', true]);
    const rows = presentRoster(short, openedOf(awarded('88.0000')), businesses);
    expect(rows.map(({ party, low, place, won }) => [party, low, place, won])).toEqual([
      ['b', true, null, false],
      ['c', false, 1, true]
    ]);
  });

  test('유찰이거나 낙찰값을 모르면 아무도 낙찰이라 하지 않는다', () => {
    expect(wonOf(roster, openedOf({ state: 'failed' }), businesses)).toEqual([]);
    expect(wonOf(roster, openedOf(awarded(null)), businesses)).toEqual([]);
  });
});
