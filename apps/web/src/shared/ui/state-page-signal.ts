/**
 * @module 책임: 세션이 끝났다는 사실(API 401)을 전체 화면 `page.sign-in`으로 넘기는 표지(서버 오류 digest)와 브라우저 신호 하나를 소유한다.
 * transport가 표지를 붙이고 신호를 켜며, 칸 경계와 전체 화면 부품은 이 판정만 읽는다 — 화면마다 status 숫자를 세지 않게 한다.
 */
import { classifyRequestFailure } from '@/shared/lib/request-failure';

/**
 * 서버 렌더 중 던진 오류는 운영 build에서 글이 지워지고 `digest`만 브라우저 경계에 닿는다. Next는 이미 digest가 있는 오류의 값을
 * 그대로 넘기므로(create-error-handler "respect the original digest"), 401 오류에 이 고정 값을 붙여 경계가 세션 끝을 알아본다.
 */
export const SIGN_IN_REQUIRED_DIGEST = 'EATBID_SIGN_IN_REQUIRED';

/** 401 오류에 표지를 단다. 오류 객체 그대로를 돌려줘 던지는 자리에서 한 줄로 쓴다. */
export function markSignInRequired<ErrorValue extends Error>(error: ErrorValue): ErrorValue {
  Object.defineProperty(error, 'digest', { value: SIGN_IN_REQUIRED_DIGEST, enumerable: false });
  return error;
}

/**
 * 서버에서 온 오류는 digest로, 브라우저에서 난 오류는 status 401(감싼 업무 오류는 `cause`를 따라)으로 판정한다. 둘 중 하나만 보면
 * 같은 세션 끝이 자리에 따라 `불러오지 못했어요`로 바뀐다.
 */
export function isSignInRequired(error: unknown): boolean {
  if (typeof error === 'object' && error !== null && 'digest' in error) {
    if (error.digest === SIGN_IN_REQUIRED_DIGEST) return true;
  }
  return classifyRequestFailure(error) === 'unauthenticated';
}

type Listener = () => void;

/**
 * 브라우저 한 탭의 세션은 하나라 신호도 하나다. 한 번 켜지면 다시 로그인해 페이지가 새로 열릴 때까지 끄지 않는다 — 끈 채로 두면 다음
 * 요청이 다시 401을 받아 화면이 깜빡인다.
 */
let signInRequired = false;
const listeners = new Set<Listener>();

export function requireSignIn(): void {
  if (signInRequired) return;
  signInRequired = true;
  for (const listener of listeners) listener();
}

export function subscribeSignInRequired(listener: Listener): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function signInRequiredSnapshot(): boolean {
  return signInRequired;
}

/** 서버 렌더에는 브라우저 세션 신호가 없다. 서버 오류는 digest로 따로 닿는다. */
export function signInRequiredServerSnapshot(): boolean {
  return false;
}

/** 시험이 탭 하나의 수명을 흉내 낼 때만 쓴다. */
export function resetSignInRequiredForTest(): void {
  signInRequired = false;
  listeners.clear();
}
