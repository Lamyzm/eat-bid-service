import { describe, expect, test } from 'bun:test';

import { rateNumber } from './rate-math';

describe('업체 상세 그림의 좌표', () => {
  test('그림 좌표 근삿값을 낸다', () => {
    expect(rateNumber('88.0315')).toBeCloseTo(88.0315, 6);
  });
});
