import { expect, test } from 'bun:test';

import { rateOf } from './rate';
import { winningRoomOf, winsIn } from './winning-room';

const room = winningRoomOf(rateOf('88.024'), rateOf('88.619'));

test('하한부터 낙찰값 바로 아래까지가 넣었으면 낙찰인 자리다', () => {
  expect(winsIn(room, rateOf('88.024'))).toBe(true);
  expect(winsIn(room, rateOf('88.6189'))).toBe(true);
  expect(winsIn(room, rateOf('88.619'))).toBe(false);
  expect(winsIn(room, rateOf('88.0239'))).toBe(false);
});

test('하한이나 낙찰값을 모르면 낙찰인 자리라고 하지 않는다', () => {
  expect(winningRoomOf(null, rateOf('88.619'))).toBeNull();
  expect(winningRoomOf(rateOf('88.024'), null)).toBeNull();
  expect(winsIn(null, rateOf('88.1'))).toBe(false);
});
