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
const NONE: NoticeValues = { picked: null, received: null, national: null };
const notShown = { state: 'none', reason: 'not-computed' };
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

  test('서버가 방식을 함께 주어도 머리는 eatbid 추천 하나이고 줄에는 값만 적는다', () => {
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
    expect(sheet.heads).toEqual(['eatbid 추천']);
    expect(sheet.rows.map(({ cells }) => cells)).toEqual([['90.100%'], ['90.200%']]);
  });

  test('명단이 나온 공고는 등수가 앞선 사업장부터 낙찰과의 차이를 싣는다', () => {
    const sheet = ownSheet(
      outcomeOf({
        state: 'opened',
        outcome: { state: 'awarded', winning: bid('88.4001', '884001') },
        rows: [
          {
            businessId: '1',
            bid: null,
            rank: null,
            result: 'not-bid',
            gapPp: null,
            shownValue: notShown
          },
          {
            businessId: '2',
            bid: bid('88.5009', '885009'),
            rank: { rank: 3 },
            result: 'above-floor',
            gapPp: { value: '0.1008' },
            shownValue: notShown
          }
        ]
      }),
      businesses,
      (businessId) => (businessId === '2' ? { ...NONE, national: rateOf('88.3') } : NONE),
      null
    );
    expect(sheet.heads).toEqual(['등수', '넣은 값', '금액', '낙찰과의 차이']);
    expect(sheet.rows.map(({ cells }) => cells[0])).toEqual(['3등', '안 넣음']);
    // 적힌 88.500%와 88.400%를 뺀다. 끝자리까지 있는 값으로 빼면 +0.101%p가 된다.
    expect(sheet.rows[0]?.cells[3]).toBe('+0.100%p');
    expect(sheet.rows[1]?.cells.slice(1)).toEqual(['–', '–', '–']);
  });

  test('명단이 나온 공고의 추천은 넣은 사업장이면 재생한 값, 넣지 않은 사업장이면 마감 전에 받은 값이다', () => {
    const picked = { rate: rateOf('88.451'), won: false, amount: '884510' };
    const sheet = ownSheet(
      outcomeOf({
        state: 'opened',
        outcome: { state: 'awarded', winning: null },
        rows: [
          {
            businessId: '1',
            bid: null,
            rank: null,
            result: 'not-bid',
            gapPp: null,
            shownValue: {
              state: 'value',
              value: { rate: { value: '88.6' }, amount: { amount: '886000' } }
            }
          },
          {
            businessId: '2',
            bid: bid('88.5', '885000'),
            rank: { rank: 3 },
            result: 'above-floor',
            gapPp: { value: '0.1' },
            shownValue: notShown
          }
        ]
      }),
      businesses,
      (businessId) => (businessId === '2' ? { ...NONE, picked } : NONE),
      null
    );
    expect(sheet.heads.at(-1)).toBe('eatbid 추천');
    expect(sheet.rows.map(({ cells }) => cells.at(-1))).toEqual(['88.451%', '88.600%']);
  });

  test('유찰된 공고는 등수 없이 넣은 사업장만 싣고 값이 없으면 그 열을 두지 않는다', () => {
    const sheet = ownSheet(
      outcomeOf({
        state: 'opened',
        outcome: { state: 'failed' },
        rows: [
          { businessId: '1', bid: null, shownValue: notShown },
          {
            businessId: '2',
            bid: bid('88.5', '885000'),
            shownValue: notShown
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
