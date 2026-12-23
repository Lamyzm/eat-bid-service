import { describe, expect, test } from 'bun:test';

import { shortFirmName } from './short-firm-name';

describe('좁은 칸의 업체 이름', () => {
  test('겹친 법인 꼴 앞머리를 모두 뗀다', () => {
    expect(shortFirmName('농업회사법인 주식회사 가나푸드')).toBe('가나푸드');
    expect(shortFirmName('(주)가나푸드')).toBe('가나푸드');
    expect(shortFirmName('㈜ 가나푸드')).toBe('가나푸드');
  });

  test('이름 가운데나 뒤의 법인 꼴과 법인 꼴뿐인 이름은 그대로 둔다', () => {
    expect(shortFirmName('가나푸드(주)')).toBe('가나푸드(주)');
    expect(shortFirmName('주식회사')).toBe('주식회사');
  });
});
