import { describe, expect, test } from 'bun:test';

import { valuesOf } from '../__fixtures__/values';
import { ratePercent } from './rate';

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
    expect(values.of('2')).toEqual({ picked: null, national: null });
  });
});
