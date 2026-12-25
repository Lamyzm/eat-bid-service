import { describe, expect, test } from 'bun:test';

import { fixedRate, valueGap } from './value-gap';

const OURS = { rate: '88.4635', amount: '3503135.00' };

describe('두 투찰값의 차이', () => {
  test('보이는 자릿수끼리 빼서 화면의 두 숫자로 셈한 것과 같다', () => {
    expect(valueGap({ rate: '89.4191', amount: '3541000' }, OURS)).toEqual({ side: 'above', points: '0.956%p', won: '37,865원' });
    expect(valueGap(OURS, { rate: '89.4191', amount: '3541000' })).toEqual({ side: 'below', points: '0.956%p', won: '37,865원' });
  });

  test('%가 셋째 자리까지 같아도 1원이라도 다르면 같다고 하지 않는다', () => {
    expect(valueGap({ rate: '88.463', amount: '3503136' }, OURS)).toEqual({ side: 'above', points: null, won: '1원' });
    expect(valueGap({ rate: '88.463', amount: '3503135' }, OURS).side).toBe('same');
  });

  test('나란히 놓는 %는 늘 셋째 자리까지 쓰고 그 뒤는 버린다', () => {
    expect(['88.78', '89', '88.5859'].map(fixedRate)).toEqual(['88.780', '89.000', '88.585']);
  });
});
