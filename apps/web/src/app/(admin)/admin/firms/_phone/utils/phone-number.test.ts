import { describe, expect, test } from 'bun:test';

import { phoneNumberError, phoneNumberOf } from './phone-number';

describe('붙여넣은 번호', () => {
  test('띄어쓰기, 괄호, 하이픈이 달라도 한 가지 표기로 맞춘다', () => {
    for (const text of [' 0420000001 ', '042)000-0001', '042 000 0001', '042-000-0001'])
      expect(phoneNumberOf(text)).toBe('042-000-0001');
  });

  test('뒷자리를 가린 번호는 저장하지 않고, 잘못 적은 번호와 다른 까닭을 보인다', () => {
    expect(phoneNumberOf('042-000-***')).toBeNull();
    expect(phoneNumberError('042-000-****')).toBe('뒷자리가 가려진 번호예요');
    expect(phoneNumberError('042-00')).toBe('전화번호를 다시 확인해 주세요');
    expect(phoneNumberError('')).toBe('전화번호를 다시 확인해 주세요');
    expect(phoneNumberError('042-000-0001')).toBeUndefined();
  });
});
