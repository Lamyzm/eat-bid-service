import { expect, test } from 'bun:test';

import { aboveFloorText } from './value-note';

test('하한과의 차이를 적고, 아주 작아도 방향을 남기며, 하한을 모르면 적지 않는다', () => {
  expect(aboveFloorText('90.120', '90.000')).toBe('하한 +0.120');
  expect(aboveFloorText('90.000', '90.000')).toBe('하한 0.000');
  expect(aboveFloorText('90.0002', '90.0000')).toBe('하한 +0.001 미만');
  expect(aboveFloorText('90.000', null)).toBeNull();
});
