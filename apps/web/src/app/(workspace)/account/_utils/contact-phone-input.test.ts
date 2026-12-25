import { describe, expect, test } from 'bun:test';

import { contactPhoneChange, contactPhoneError, savedText } from './contact-phone-input';

describe('설정 화면 전화번호 칸 판정', () => {
  test('비워 두면 보내지 않고, 저장된 번호가 있을 때 비우면 지운다', () => {
    expect(contactPhoneChange('  ', null)).toEqual({ kind: 'unchanged' });
    expect(contactPhoneChange('', '010-1234-5678')).toEqual({ kind: 'save', phoneNumber: null });
  });

  test('하이픈 없이 적어도 맞춘 꼴로 저장하고, 저장된 번호와 같으면 보내지 않는다', () => {
    expect(contactPhoneChange('01012345678', null)).toEqual({
      kind: 'save',
      phoneNumber: '010-1234-5678'
    });
    expect(contactPhoneChange('010 1234 5678', '010-1234-5678')).toEqual({ kind: 'unchanged' });
  });

  test('적은 것도 저장된 것도 없으면 적어 달라고 하고, 저장된 번호를 비우는 것은 지우기다', () => {
    expect(contactPhoneError(' ', null)).toBe('연락받을 번호를 적어 주세요.');
    expect(contactPhoneError('', '010-1234-5678')).toBeUndefined();
    expect(savedText(null)).toBe('번호를 삭제했어요');
  });

  test('전화번호 꼴이 아니면 틀림이다', () => {
    expect(contactPhoneChange('010-12', null)).toEqual({ kind: 'invalid' });
  });
});
