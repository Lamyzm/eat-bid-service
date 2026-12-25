import { describe, expect, test } from 'bun:test';

import { passView } from './present-pass';

const TODAY = '2026-12-25';

describe('이용권 칸', () => {
  test('이용 중이면 만료일까지 남은 날을 센다', () => {
    expect(
      passView({ state: 'active', expiresOn: '2027-01-31', endingSoon: false }, TODAY)
    ).toEqual({ kind: 'days', daysLeft: 37, caption: '남았어요. 만료일 2027-01-31' });
  });

  test('만료일 당일은 0일이고 오늘까지라고 말한다', () => {
    expect(passView({ state: 'active', expiresOn: TODAY, endingSoon: true }, TODAY)).toEqual({
      kind: 'days',
      daysLeft: 0,
      caption: '오늘까지 쓸 수 있어요. 만료일 2026-12-25'
    });
  });

  test('없는 것과 끝난 것을 다른 말로 부른다', () => {
    expect(passView({ state: 'none' }, TODAY)).toMatchObject({ word: '없음' });
    expect(passView({ state: 'ended', expiresOn: '2026-12-01' }, TODAY)).toEqual({
      kind: 'word',
      word: '만료',
      caption: '만료일 2026-12-01'
    });
  });
});
