/** @module 책임: provider가 로그인하지 못한 사람을 돌려보내며 주소에 붙이는 오류 코드를 실패·취소·모르는 값으로만 읽는다. */
import { SIGN_IN_ERROR_PARAMETER, loginRouteWithError, type LoginRoute } from './return-path';

/** 사용자가 Google 화면에서 스스로 취소했다는 값이다. 실패가 아니므로 화면은 아무 말도 하지 않는다. */
const CANCELLED = 'access_denied';

/**
 * 오류 코드의 꼴이다. 코드 목록을 옮겨 적지 않는 이유는 provider 판이 올라 코드가 늘면 그 실패만 다시 말없이 지나가기 때문이다(#1450).
 * 꼴이 맞는 값도 화면에 그리지 않고 실패했다는 사실만 넘긴다.
 */
const ERROR_CODE = /^[a-z][a-z_]{0,63}$/i;

function isErrorCode(value: unknown): value is string {
  return typeof value === 'string' && ERROR_CODE.test(value);
}

/** 로그인 화면이 실패를 말할지 정한다. */
export function isSignInFailure(value: unknown): boolean {
  return isErrorCode(value) && value !== CANCELLED;
}

/** 첫 화면에 닿은 옛 실패 주소를 로그인 화면 주소로 바꾼다. 오류 코드가 없으면 `null`이다. */
export function signInErrorRoute(search: URLSearchParams): LoginRoute | null {
  const code = search.get(SIGN_IN_ERROR_PARAMETER);
  return isErrorCode(code) ? loginRouteWithError(code) : null;
}
