import { expect, test } from 'bun:test';

import { floorRateText } from './floor-rate-text';

test('하한율은 소수 끝의 0만 떼고 정수의 0은 남긴다', () => {
  expect(['88.000', '87.7450', '90', '90.0'].map(floorRateText)).toEqual([
    '하한율 88%',
    '하한율 87.745%',
    '하한율 90%',
    '하한율 90%'
  ]);
});
