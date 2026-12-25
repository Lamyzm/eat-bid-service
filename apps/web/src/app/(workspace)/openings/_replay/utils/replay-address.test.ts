import { describe, expect, test } from 'bun:test';

import { isDayBehind } from './replay-address';

const HOST = 'https://example.test';
const REPLAY = `${HOST}/openings?day=2026-02-24&area=all&auction=12`;

describe('다시 보기를 닫을 때 뒤로 가도 되는지', () => {
  test('같은 하루 그림에서 열었으면 뒤로 간다', () => {
    expect(isDayBehind(`${HOST}/openings?day=2026-02-24&area=all`, REPLAY)).toBe(true);
  });

  test('날짜와 지역이 주소에 없던 첫 화면에서 열었어도 뒤로 간다', () => {
    expect(isDayBehind(`${HOST}/openings`, REPLAY)).toBe(true);
  });

  test('다른 화면이나 다른 날에서 왔으면 뒤로 가지 않는다', () => {
    expect(isDayBehind(`${HOST}/home`, REPLAY)).toBe(false);
    expect(isDayBehind(`${HOST}/openings?day=2026-02-23&area=all`, REPLAY)).toBe(false);
    expect(isDayBehind(null, REPLAY)).toBe(false);
  });

  test('다시 보는 동안 사업장을 바꿨으면 뒤로 가지 않는다', () => {
    expect(isDayBehind(`${HOST}/openings?day=2026-02-24`, `${REPLAY}&biz=3`)).toBe(false);
  });

  test('앞 기록도 다시 보기면 뒤로 가지 않는다', () => {
    expect(isDayBehind(`${HOST}/openings?day=2026-02-24&auction=11`, REPLAY)).toBe(false);
  });
});
