/**
 * @module 책임: 이 창이 카카오톡 같은 앱 안의 브라우저인지 사용자 에이전트로 가리고, 거기서 나갈 길(열 브라우저 이름, 옮길 주소, 바깥을 부르는 주소)과 그때 하는 말을
 * 정한다. Google은 앱 안의 브라우저에서 하는 로그인을 정책으로 막으므로(OAuth 2.0 정책 "Use secure browsers") 로그인 단추가 이 판정을 먼저 본다(#1443).
 */

export const IN_APP_BLOCKED = '이 앱에서는 Google 로그인이 안 돼요.';

/** 앱 안의 브라우저에서 나갈 길이다. */
export interface InAppExit {
  /** 휴대폰에 처음부터 깔려 있어 이름만 듣고 찾을 수 있는 브라우저다. */
  readonly browser: '사파리' | '크롬';
  /** 옮겨 열 로그인 주소다. */
  readonly address: string;
  /** 바깥 브라우저를 부르는 주소다. 카카오톡에만 있고, 다른 앱에서는 사장님이 직접 옮겨야 한다. */
  readonly opens: string | null;
}

/** 앞은 앱이 스스로 적는 이름이고, 마지막 `; wv)`는 안드로이드가 앱 안의 웹 화면에 붙이는 표지다. */
const OTHER_APPS = /NAVER\(inapp|Instagram|FBAN|FBAV|\bLine\/|DaumApps|\bBAND\/|; wv\)/i;

/** 보통 브라우저면 null이다. 모르는 앱도 null이라 지금처럼 Google로 간다 — 되는 로그인을 막는 쪽이 더 나쁘다. */
export function inAppExit(userAgent: string, address: string): InAppExit | null {
  const kakao = /KAKAOTALK/i.test(userAgent);
  if (!kakao && !OTHER_APPS.test(userAgent)) return null;
  // 아이패드는 스스로를 맥이라고 적는다.
  const browser = /iPhone|iPad|iPod|Macintosh/.test(userAgent) ? '사파리' : '크롬';
  return { browser, address, opens: kakao ? kakaoOpenOutside(address) : null };
}

export function openInSentence({ browser }: InAppExit): string {
  return `${browser}에서 열어 주세요.`;
}

/**
 * 카카오톡이 이 주소를 받으면 바깥 브라우저로 연다. 카카오가 공식으로 지원하는 기능이 아니라(데브톡 143574) 어느 날 조용히 멈출 수 있다. 부르는 쪽은
 * 성공했다고 보지 말고 손으로 옮기는 길을 함께 보인다.
 */
function kakaoOpenOutside(address: string): string {
  return `kakaotalk://web/openExternal?url=${encodeURIComponent(address)}`;
}
