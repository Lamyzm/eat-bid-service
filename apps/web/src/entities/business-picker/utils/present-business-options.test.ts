import { describe, expect, test } from 'bun:test';

import { presentBusinessOptions } from './present-business-options';

describe('사업장 고르기 묶음', () => {
  test('값 받는 곳만 고를 수 있고, 안 받는 곳은 까닭과 함께 접은 줄로 간다', () => {
    const view = presentBusinessOptions([
      { businessId: '1', name: '사업장 1', receivesValue: true },
      {
        businessId: '2',
        name: '사업장 2',
        receivesValue: false,
        notReceivingReason: '양산시 제한 공고만 넣는 곳'
      },
      { businessId: '3', name: '사업장 3', receivesValue: false }
    ]);
    expect(view.receiving.map((business) => business.businessId)).toEqual(['1']);
    expect(view.notReceiving.map((business) => business.reason)).toEqual([
      '양산시 제한 공고만 넣는 곳',
      '이 계정에서 값을 받지 않는 사업장'
    ]);
    expect(view.foldLabel).toBe('값 안 받는 곳 2곳');
  });

  test('넣을 수 있는 곳을 위로 올리되 같은 무리 안 순서는 지킨다', () => {
    const view = presentBusinessOptions([
      { businessId: '1', name: '가', receivesValue: true },
      { businessId: '5', name: '나', receivesValue: true, preferred: true },
      { businessId: '7', name: '다', receivesValue: true },
      { businessId: '9', name: '라', receivesValue: true, preferred: true }
    ]);
    expect(view.receiving.map((business) => business.businessId)).toEqual(['5', '9', '1', '7']);
  });

  test('값 안 받는 곳이 없으면 접은 줄을 두지 않는다', () => {
    const view = presentBusinessOptions([{ businessId: '1', name: '가', receivesValue: true }]);
    expect(view.foldLabel).toBeNull();
    expect(view.notReceiving).toEqual([]);
  });
});
