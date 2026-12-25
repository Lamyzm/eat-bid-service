/**
 * @module 책임: 이 창이 카카오톡 같은 앱 안의 브라우저인지 사용자 에이전트로 가리고, 거기서 빠져나갈 주소와 브라우저 이름을 정한다. Google은 앱 안의
 * 브라우저에서 하는 로그인을 정책으로 막으므로(OAuth 2.0 정책 "Use secure browsers") 로그인 단추가 이 판정을 먼저 본다(#1443).
 */

/** 카카오톡만 바깥 브라우저를 부르는 주소가 있다. 다른 앱은 사장님이 직접 옮겨야 한다. */
export type InAppBrowser = 'kakaotalk' | 'other';

/** 앞은 앱이 스스로 적는 이름이고, 마지막 `; wv)`는 안드로이드가 앱 안의 웹 화면에 붙이는 표지다. */
const OTHER_APPS = /NAVER\(inapp|Instagram|FBAN|FBAV|Line\/|DaumApps|BAND\/|; wv\)/i;

/** 보통 브라우저면 null이다. 모르는 앱도 null이라 지금처럼 Google로 간다 — 되는 로그인을 막는 쪽이 더 나쁘다. */
export function inAppBrowser(userAgent: string): InAppBrowser | null {
  if (/KAKAOTALK/i.test(userAgent)) return 'kakaotalk';
  return OTHER_APPS.test(userAgent) ? 'other' : null;
}

/** 휴대폰에 처음부터 깔려 있어 이름만 듣고 찾을 수 있는 브라우저다. */
export function phoneBrowserName(userAgent: string): '사파리' | '크롬' {
  return /iPhone|iPad|iPod/.test(userAgent) ? '사파리' : '크롬';
}

/**
 * 카카오톡이 이 주소를 받으면 바깥 브라우저로 연다. 카카오가 공식으로 지원하는 기능이 아니라(데브톡 143574) 어느 날 조용히 멈출 수 있다. 부르는 쪽은
 * 성공했다고 보지 말고 손으로 옮기는 길을 함께 보인다.
 */
export function kakaoOpenOutside(address: string): string {
  return `kakaotalk://web/openExternal?url=${encodeURIComponent(address)}`;
}
