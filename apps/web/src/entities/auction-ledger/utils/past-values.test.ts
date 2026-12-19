import { describe, expect, test } from 'bun:test';

import type { AuctionLedgerRowWire } from '@eatbid/contracts/api/v1/me';

import { withPastValue } from './past-values';

type Row = Pick<AuctionLedgerRowWire, 'eatbid' | 'beforePass'>;

const value = {
  rate: { kind: 'base-relative', value: '90.1234' },
  amount: { amount: '901234.00', currency: 'KRW' }
} as never;
const prior = {
  value,
  modelVersion: '0123456789ab',
  trainingFromMonth: '2023-10',
  trainingThroughMonth: '2026-09'
} as const;

describe('지난 값은 이용권과 상관없이 보인다(#1150)', () => {
  test('이용권 밖 줄은 미리 계산해 둔 값을 eatbid 값으로 쓴다', () => {
    expect(
      withPastValue<Row>({ eatbid: { state: 'none', reason: 'outside-pass' }, beforePass: prior })
    ).toEqual({
      eatbid: { state: 'value', value, modelVersion: '0123456789ab' },
      beforePass: null
    });
  });

  test('미리 낸 값도 없으면 이용권 없음이 아니라 계산 전이다', () => {
    expect(
      withPastValue<Row>({ eatbid: { state: 'none', reason: 'outside-pass' }, beforePass: null })
        .eatbid
    ).toEqual({
      state: 'none',
      reason: 'not-computed'
    });
  });

  test('받은 값과 계산 전 줄은 그대로 둔다', () => {
    const received: Row = {
      eatbid: { state: 'value', value, modelVersion: 'x' },
      beforePass: null
    };
    expect(withPastValue(received)).toBe(received);
  });
});
