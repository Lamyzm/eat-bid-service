import { describe, expect, test } from 'bun:test';

import type { MyAuctionOutcomeV1Response } from '@eatbid/contracts/api/v1/me';

import type { NoticeValues } from '@/app/(workspace)/auctions/[auctionId]/_utils/eatbid-value';
import type { OwnBusiness } from '@/app/(workspace)/auctions/[auctionId]/_utils/names';
import { rateOf } from '@/app/(workspace)/auctions/[auctionId]/_utils/rate';

import { ownSheet } from './own-rows';

const businesses = ['1', '2'].map((businessId) => ({
  businessId,
  name: `사업장 ${businessId}`
})) as unknown as readonly OwnBusiness[];
const outcomeOf = (value: unknown) => value as MyAuctionOutcomeV1Response;
const bid = (rate: string, amount: string) => ({ rate: { value: rate }, amount: { amount } });
const NONE: NoticeValues = { picked: null, models: [], national: null };
const noValue = () => NONE;

describe('보고서의 사업장 표', () => {
  test('명단이 나오기 전에는 넣은 값과 금액, 그때의 eatbid 값을 싣는다', () => {
    const sheet = ownSheet(
      outcomeOf({
        state: 'not-opened',
        beforeOpening: {
          rows: [
            { businessId: '1', bid: null, eatbid: { state: 'no-pass' } },
            {
              businessId: '2',
              bid: bid('88.5', '885000'),
              eatbid: {
                state: 'value',
                modelId: 'k2',
                position: { baseRelativeRate: { value: '88.4' }, amount: { amount: '884000' } }
              }
            }
          ]
        }
      }),
      businesses,
      noValue,
      null
    );
    expect(sheet.heads.slice(0, 2)).toEqual(['넣은 값', '금액']);
    expect(sheet.heads).toHaveLength(3);
    expect(sheet.rows.map(({ name }) => name)).toEqual(['사업장 2', '사업장 1']);
    expect(sheet.rows[1]?.cells).toEqual(['–', '–', '이용권 없음']);
  });

  test('사업장마다 방식이 다르면 머리에 방식 이름을 쓰지 않고 줄마다 적는다', () => {
    const row = (businessId: string, modelId: string, rate: string) => ({
      businessId,
      bid: null,
      eatbid: {
        state: 'value',
        modelId,
        position: { baseRelativeRate: { value: rate }, amount: { amount: '1000' } }
      }
    });
    const sheet = ownSheet(
      outcomeOf({
        state: 'not-opened',
        beforeOpening: { rows: [row('1', 'k2', '90.1'), row('2', 'v6', '90.2')] }
      }),
      businesses,
      noValue,
      null
    );
    expect(sheet.heads).toEqual(['eatbid 값']);
    expect(sheet.rows[0]?.cells[0]?.endsWith(' 90.100%')).toBe(true);
  });

  test('명단이 나온 공고는 등수가 앞선 사업장부터 낙찰과의 차이를 싣는다', () => {
    const sheet = ownSheet(
      outcomeOf({
        state: 'opened',
        outcome: { state: 'awarded' },
        rows: [
          { businessId: '1', bid: null, rank: null, result: 'not-bid', gapPp: null },
          {
            businessId: '2',
            bid: bid('88.5', '885000'),
            rank: { rank: 3 },
            result: 'above-floor',
            gapPp: { value: '0.1' }
          }
        ]
      }),
      businesses,
      (businessId) => (businessId === '2' ? { ...NONE, national: rateOf('88.3') } : NONE),
      null
    );
    expect(sheet.heads).toEqual(['등수', '넣은 값', '금액', '낙찰과의 차이', 'eatbid 값']);
    expect(sheet.rows.map(({ cells }) => cells[0])).toEqual(['3등', '안 넣음']);
    expect(sheet.rows[1]?.cells.slice(1)).toEqual(['–', '–', '–', '–']);
  });

  test('명단이 나온 공고의 추천 값은 서버가 추천으로 준 값이고 머리가 eatbid 추천이다', () => {
    const picked = {
      rate: rateOf('88.451'),
      won: false,
      amount: '884510',
      same: null
    };
    const sheet = ownSheet(
      outcomeOf({
        state: 'opened',
        outcome: { state: 'awarded' },
        rows: [{ businessId: '1', bid: null, rank: null, result: 'not-bid', gapPp: null }]
      }),
      businesses,
      () => ({ ...NONE, picked, models: [{ modelId: 'k2', rate: rateOf('88.4'), won: false }] }),
      null
    );
    expect(sheet.heads.at(-1)).toBe('eatbid 추천');
    expect(sheet.rows[0]?.cells.at(-1)).toBe('88.451%');
  });

  test('유찰된 공고는 등수 없이 넣은 사업장만 싣고 값이 없으면 그 열을 두지 않는다', () => {
    const sheet = ownSheet(
      outcomeOf({
        state: 'opened',
        outcome: { state: 'failed' },
        rows: [
          { businessId: '1', bid: null, shownValue: { state: 'none', reason: 'not-computed' } },
          {
            businessId: '2',
            bid: bid('88.5', '885000'),
            shownValue: { state: 'none', reason: 'not-computed' }
          }
        ]
      }),
      businesses,
      noValue,
      null
    );
    expect(sheet.heads).toEqual(['넣은 값', '금액']);
    expect(sheet.rows.map(({ name }) => name)).toEqual(['사업장 2']);
  });
});
