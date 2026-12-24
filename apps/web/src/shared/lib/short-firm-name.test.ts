import { describe, expect, test } from 'bun:test';

import { shortFirmName } from './short-firm-name';

describe('좁은 칸의 업체 이름', () => {
  test('겹친 법인 꼴 앞머리를 모두 뗀다', () => {
    expect(shortFirmName('농업회사법인 주식회사 가나푸드')).toBe('가나푸드');
    expect(shortFirmName('(주)가나푸드')).toBe('가나푸드');
    expect(shortFirmName('㈜ 가나푸드')).toBe('가나푸드');
  });

  test('이름 뒤에 붙은 법인 꼴도 뗀다', () => {
    expect(shortFirmName('가나푸드(주)')).toBe('가나푸드');
    expect(shortFirmName('농업회사법인 가나푸드 주식회사')).toBe('가나푸드');
  });

  test('이름 가운데의 법인 꼴과 법인 꼴뿐인 이름은 그대로 둔다', () => {
    expect(shortFirmName('가나(주)푸드')).toBe('가나(주)푸드');
    expect(shortFirmName('주식회사')).toBe('주식회사');
  });
});
