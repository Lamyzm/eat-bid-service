import { describe, expect, test } from 'bun:test';

import { isSignInFailure, signInErrorRoute } from './sign-in-error';

describe('로그인하지 못하고 돌아온 주소 읽기', () => {
  test('오류 코드가 있으면 실패로 읽고 취소는 실패로 읽지 않는다', () => {
    expect(isSignInFailure('invalid_code')).toBe(true);
    expect(isSignInFailure('state_mismatch')).toBe(true);
    expect(isSignInFailure('access_denied')).toBe(false);
  });

  test('오류 코드의 꼴이 아닌 값은 없는 것으로 읽는다', () => {
    for (const value of [
      undefined,
      '',
      ['invalid_code', 'x'],
      '<b>실패</b>',
      'a b',
      'x'.repeat(65)
    ]) {
      expect(isSignInFailure(value)).toBe(false);
    }
  });

  test('첫 화면에 닿은 옛 주소는 오류 코드만 지닌 로그인 주소가 된다', () => {
    expect(signInErrorRoute(new URLSearchParams('error=invalid_code&error_description=x'))).toBe(
      '/login?error=invalid_code'
    );
    expect(signInErrorRoute(new URLSearchParams('utm_source=x'))).toBeNull();
    expect(signInErrorRoute(new URLSearchParams('error=//evil.example'))).toBeNull();
  });
});
