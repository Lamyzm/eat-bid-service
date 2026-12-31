import { describe, expect, test } from 'bun:test';

import { steady } from './steady';

describe('같은 값이면 같은 객체', () => {
  test('읽을 때마다 새 객체가 나와도 값이 같으면 앞서 준 것을 준다', () => {
    let stage = 0;
    const read = steady(
      () => ({ stage }),
      (left, right) => left.stage === right.stage
    );
    const first = read();
    expect(read()).toBe(first);
    stage = 1;
    const second = read();
    expect(second).toEqual({ stage: 1 });
    expect(read()).toBe(second);
  });
});
