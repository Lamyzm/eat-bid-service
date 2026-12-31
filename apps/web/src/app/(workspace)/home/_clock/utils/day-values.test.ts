import type { NoticeValueRowWire } from '@eatbid/contracts/api/v1/me';
import { describe, expect, test } from 'bun:test';

import { value } from '@/app/(workspace)/home/__fixtures__/home';
import { kst } from '@/app/(workspace)/home/__fixtures__/notices';
import type { DayNotice } from './day-notices';
import { lineWords, noticeValues } from './day-values';

const notice = (input: Partial<DayNotice> = {}): DayNotice => ({
  auctionId: '1',
  organization: '새봄초등학교',
  subject: { kind: 'items', first: '육류', rest: 0 } as unknown as DayNotice['subject'],
  closesAt: kst(13),
  opensAt: kst(14),
  baseAmount: '6825160.00',
  isOpen: true,
  result: null,
  bids: [],
  valueState: 'value',
  ...input
});

/** 사업장마다의 추천이다. null이면 공고를 열어야 값이 나온다. */
const row = (rates: Readonly<Record<string, string | null>>) =>
  ({
    auctionId: '1',
    businesses: Object.entries(rates).map(([businessId, rate]) => ({
      businessId,
      cell:
        rate === null
          ? { state: 'not-opened' }
          : {
              state: 'value',
              method: 'market-pick',
              position: { baseRelativeRate: value(rate).rate, amount: value(rate).amount },
              nationalReason: null
            }
    }))
  }) as unknown as NoticeValueRowWire;

const texts = (...input: Parameters<typeof lineWords>) =>
  lineWords(...input).map(({ text }) => text);

describe('펼친 목록의 사업장마다 값', () => {
  test('넣은 곳은 넣은 값, 넣지 않은 곳은 추천이고, 다르게 넣었을 때만 추천을 곁에 둔다', () => {
    const values = noticeValues(
      notice({
        bids: [
          { businessId: '1', rate: '90.0311', amount: '6144770.00', result: null },
          { businessId: '2', rate: '90.4000', amount: '6169945.00', result: null }
        ]
      }),
      row({ '1': '90.0311', '2': '90.0525', '3': '90.0311' }),
      ['1', '2', '3']
    );
    expect(values).toEqual({
      kind: 'grid',
      unopened: 0,
      values: [
        { businessId: '1', isEntered: true, percent: '90.031%', suggested: null, result: null },
        {
          businessId: '2',
          isEntered: true,
          percent: '90.400%',
          suggested: '90.052%',
          result: null
        },
        { businessId: '3', isEntered: false, percent: '90.031%', suggested: null, result: null }
      ]
    });
  });

  test('추천대로 넣은 값은 %의 끝자리가 달라도 다르게 넣었다고 하지 않는다', () => {
    const suggestedOf = (rate: string, amount: string | null) =>
      noticeValues(
        notice({ bids: [{ businessId: '1', rate, amount, result: null }] }),
        row({ '1': '90.0309' }),
        ['1']
      );
    // 추천 금액을 원 단위로 올려 넣으면 비율이 90.0310%가 된다.
    expect(suggestedOf('90.0310', '5000000.00')).toMatchObject({
      value: { percent: '90.031%', suggested: null }
    });
    expect(suggestedOf('90.0309', null)).toMatchObject({ value: { suggested: null } });
    expect(suggestedOf('90.0410', '5000100.00')).toMatchObject({ value: { suggested: '90.030%' } });
  });

  test('사업장이 하나면 값 하나이고, 넣었는데 값을 모르면 비워 둔다', () => {
    const own = noticeValues(
      notice({ bids: [{ businessId: '1', rate: null, amount: null, result: null }] }),
      row({ '1': '90.0311' }),
      ['1']
    );
    expect(own).toEqual({
      kind: 'one',
      value: { businessId: '1', isEntered: true, percent: null, suggested: '90.031%', result: null }
    });
  });

  test('공고를 열어야 나오는 값은 세어 두고, 하나도 없으면 그 말만 남긴다', () => {
    const closed = row({ '1': null, '2': null });
    expect(noticeValues(notice(), closed, ['1', '2'])).toEqual({ kind: 'unopened' });
    expect(
      noticeValues(
        notice({ bids: [{ businessId: '1', rate: '90.0311', amount: null, result: null }] }),
        closed,
        ['1', '2']
      )
    ).toMatchObject({ kind: 'grid', unopened: 1 });
  });

  test('값이 없는 공고에는 값을 세우지 않는다', () => {
    expect(noticeValues(notice(), null, ['1', '2'])).toEqual({ kind: 'none' });
  });

  test('결과가 나온 공고에는 추천을 빼고 넣은 사업장마다 값과 등수를 두며, 값을 모르는 곳도 넣은 곳으로 남긴다', () => {
    const over = (businessIds: readonly string[]) =>
      noticeValues(
        notice({
          result: { result: 'above-floor', rank: 2 },
          bids: [
            {
              businessId: '1',
              rate: '90.0311',
              amount: null,
              result: { result: 'above-floor', rank: 2 }
            },
            {
              businessId: '2',
              rate: null,
              amount: null,
              result: { result: 'below-floor', rank: null }
            }
          ]
        }),
        row({ '1': '90.0525', '2': '90.0525', '3': '90.0525' }),
        businessIds
      );
    const mine = { businessId: '1', isEntered: true, percent: '90.031%', suggested: null };
    expect(over(['1'])).toEqual({ kind: 'one', value: { ...mine, result: '2등' } });
    expect(over(['1', '2', '3'])).toEqual({
      kind: 'grid',
      unopened: 0,
      values: [
        { ...mine, result: '2등' },
        { ...mine, businessId: '2', percent: null, result: '하한미달' }
      ]
    });
  });

  test('명단을 기다리는 사업장에는 결과를 붙이지 않는다', () => {
    const pending = { result: 'roster-pending', rank: null } as const;
    const bids = [{ businessId: '1', rate: '90.0311', amount: null, result: pending }];
    expect(noticeValues(notice({ result: pending, bids }), null, ['1'])).toMatchObject({
      value: { result: null }
    });
  });

  test('이름 줄의 말은 격자가 무엇인지, 넣은 곳 수, 값이 없는 까닭을 말한다', () => {
    const grid = { kind: 'grid', values: [], unopened: 0 } as const;
    expect(texts(notice(), grid, true)).toEqual(['eatbid 추천']);
    expect(
      texts(
        notice({ bids: [{ businessId: '1', rate: null, amount: null, result: null }] }),
        grid,
        true
      )
    ).toEqual(['넣음 1곳']);
    expect(
      texts(
        notice({
          bids: [{ businessId: '1', rate: null, amount: null, result: null }],
          valueState: 'floor-rate-excluded'
        }),
        grid,
        true
      )
    ).toEqual(['하한율 88%', '넣음 1곳']);
    expect(texts(notice({ valueState: 'not-computed' }), { kind: 'none' }, true)).toEqual([
      '계산 전'
    ]);
    expect(texts(notice(), { kind: 'none' }, true)).toEqual([]);
  });
});
