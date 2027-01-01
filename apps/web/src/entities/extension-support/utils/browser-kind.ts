/**
 * @module 책임: 내 계정 크롬 확장 줄과 도움말 확장 추가하기가 어떤 행동·안내를 보일지 고르는 브라우저 갈래(크롬 계열 PC·다른 PC 브라우저·PC 아님)를 user agent로
 * 판정한다. 화면 표시용 힌트일 뿐 서버 판정에 쓰지 않는다 — 틀려도 단추를 감추거나 안내를 바꿀 뿐이다(onboarding spec §4).
 */

/** `chromium`은 확장을 받는 크롬·엣지, `other-desktop`은 그 밖의 PC 브라우저, `not-pc`는 휴대폰·태블릿이다. */
export type BrowserKind = 'chromium' | 'other-desktop' | 'not-pc';

export interface BrowserHints {
  readonly userAgent: string;
  /** User-Agent Client Hints의 `mobile`. 크롬 계열만 주고 다른 브라우저에는 없다. */
  readonly mobile?: boolean;
  /** iPadOS 사파리는 맥 user agent를 내므로 터치 지점 수로 가른다. */
  readonly maxTouchPoints?: number;
}

const MOBILE_AGENT = /Android|iPhone|iPad|iPod|Mobile/;
// 크롬 user agent를 그대로 달고 오는 크로미움 계열 가운데 ADR 0078 결정 2(크롬·엣지) 밖인 것. 웨일은 시험 전까지 여기다(spec §6).
const OTHER_CHROMIUM = /Whale\/|OPR\/|SamsungBrowser\/|YaBrowser\//;

export function classifyBrowser({
  userAgent,
  mobile,
  maxTouchPoints = 0
}: BrowserHints): BrowserKind {
  const iPadAsMac = userAgent.includes('Macintosh') && maxTouchPoints > 1;
  // 큰 안드로이드 태블릿과 '데스크톱 사이트'를 켠 휴대폰의 크롬은 Android 없이 리눅스 PC user agent를 낸다. 크롬 OS는 PC다.
  const androidAsLinux =
    userAgent.includes('Linux x86_64') && !userAgent.includes('CrOS') && maxTouchPoints > 1;
  if (mobile === true || MOBILE_AGENT.test(userAgent) || iPadAsMac || androidAsLinux)
    return 'not-pc';
  if (OTHER_CHROMIUM.test(userAgent)) return 'other-desktop';
  if (isEdge(userAgent) || userAgent.includes('Chrome/')) return 'chromium';
  return 'other-desktop';
}

/** 엣지인지다. 엣지는 확장을 추가하는 단추의 글자와 자리가 크롬과 다르다. */
export function isEdge(userAgent: string): boolean {
  return userAgent.includes('Edg/');
}
