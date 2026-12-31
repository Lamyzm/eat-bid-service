import { describe, expect, test } from 'bun:test';

import { belowFloorText } from './below-floor-text';

describe('하한미달한 값과 하한선의 거리', () => {
  test('화면에 적힌 두 값을 뺀 만큼 아래라고 말한다', () => {
    // 끝자리까지 빼면 0.2724라 0.272로 보이지만, 적힌 두 값은 88.032와 88.305다.
    expect(belowFloorText('88.0329', '88.3053')).toBe('하한보다 0.273%p 아래');
  });

  test('적힌 글이 하한과 같아도 하한미달이라고 말한다', () => {
    expect(belowFloorText('88.3051', '88.3053')).toBe('하한미달, 차이 0.001%p 미만');
  });

  test('%가 끝자리까지 같으면 차이 없이 하한미달만 말한다', () => {
    expect(belowFloorText('89.7450', '89.7450')).toBe('하한미달');
  });
});
