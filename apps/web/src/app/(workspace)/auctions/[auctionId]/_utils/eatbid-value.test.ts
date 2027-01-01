import { describe, expect, test } from 'bun:test';

import { valuesOf } from '../__fixtures__/values';
import { offeredIn, receivedOf, withReceived } from './eatbid-value';
import { rateOf, ratePercent } from './rate';

const outcome = {
  state: 'opened',
  rows: ['not-bid', 'above-floor'].map((result, index) => ({
    businessId: String(index + 1),
    result,
    shownValue: {
      state: 'value',
      value: { rate: { value: '88.4519' }, amount: { amount: '884519.00' } }
    }
  }))
} as unknown as Parameters<typeof receivedOf>[0];

describe('eatbid 추천의 값', () => {
  test('서버가 추천으로 준 값과 낙찰 여부를 그대로 쓰고, 방식마다의 값은 싣지 않는다', () => {
    const values = valuesOf([{ auctionId: '1', replay: '88.612', won: true }]);
    const { picked, national } = values.of('1');
    expect(picked).toEqual({ rate: expect.anything(), won: true, amount: '885000.00' });
    expect(picked?.rate.text).toBe('88.612');
    expect(national).toBeNull();
  });

  test('추천은 소수 셋째 자리에서 버려 보인다', () => {
    const { picked } = valuesOf([{ auctionId: '1', replay: '89.0128' }]).of('1');
    expect(picked === null ? null : ratePercent(picked.rate)).toBe('89.012%');
  });

  test('넣지 않은 공고는 추천 대신 전국 값을 갖고, 모르는 공고는 둘 다 없다', () => {
    const values = valuesOf([{ auctionId: '1', replay: null, national: '88.400' }]);
    expect(values.of('1').picked).toBeNull();
    expect(values.of('1').national?.text).toBe('88.400');
    expect(values.of('2')).toEqual({ picked: null, received: null, national: null });
  });
});

describe('넣지 않은 이 공고에서 받은 추천', () => {
  test('마감 전에 받은 값을 쓰고, 넣은 사업장과 값을 받지 않은 사업장은 없다', () => {
    const received = receivedOf(outcome, '1');
    expect(received === null ? null : ratePercent(received.rate)).toBe('88.451%');
    expect(received?.amount).toBe('884519.00');
    expect(receivedOf(outcome, '2')).toBeNull();
    expect(receivedOf(outcome, null)).toBeNull();
    const [row] = outcome.rows;
    const without = { ...outcome, rows: [{ ...row, shownValue: { state: 'none' } }] };
    expect(receivedOf(without as unknown as typeof outcome, '1')).toBeNull();
  });

  test('이 공고의 전국 값은 받은 값이 없어도 빼고, 지난 회차의 전국 값은 그대로 둔다', () => {
    const values = valuesOf([
      { auctionId: '1', replay: null, national: '88.400' },
      { auctionId: '2', replay: null, national: '88.300' }
    ]);
    const received = { rate: rateOf('88.451'), amount: '884510.00' };
    expect(offeredIn(withReceived(values, '1', received).of('1'))).toBe(received);
    const empty = withReceived(values, '1', null);
    expect(empty.of('1')).toEqual({ picked: null, received: null, national: null });
    expect(empty.of('2').national?.text).toBe('88.300');
  });
});
