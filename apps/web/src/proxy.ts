/**
 * @module 책임: 업무 화면 요청이 렌더를 시작하기 전에 provider 세션 쿠키 유무로 로그인 화면 이동과 루트에서 보일
 * 랜딩을 결정하고, 고지 문서 밖의 앱 표면 응답에 색인 거부 헤더를 붙인다.
 *
 * 여기서 하는 것은 인가가 아니라 안내다. 권위는 Nest guard이며 그것이 401을 돌려주기 때문에 데이터가
 * 새지 않는다(ADR 0032 §1·§12). 이 자리에서 세션을 서버에 물어보지 않는 이유는 두 가지다. 요청마다
 * 왕복 하나가 붙어 게이트 자체가 부하가 되고, 헤더 조작으로 우회된 전례(CVE-2025-29927)가 있는 지점을
 * 유일한 판정으로 삼으면 진실 원천이 둘이 된다. app 계정 초기화 여부는 쿠키가 답할 수 없으므로
 * `(workspace)/layout.tsx`의 세션 계약 loader가 맡는다.
 */
import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';
import type { Route } from 'next';

import { RETURN_PATH_HEADER, loginRouteWithReturn } from '@/shell/auth/return-path';
import { hasProviderSessionCookie } from '@/shell/auth/session-cookie';
import { INDEXABLE_SCREEN_PATHS } from '@/shell/site/public-paths';

/**
 * 게이트와 색인 거부 둘 다에서 빠지는 경로다. Nest ingress와 캐시 무효화 handler는 화면이 아니라
 * 각자의 토큰·guard로 스스로를 지키고, Sentry tunnel은 브라우저가 보내는 보고 경로다. 화면을 여기에
 * 더하면 그 화면만 조용히 공개되므로 목록은 화면이 아닌 표면만 담는다.
 */
const NON_SCREEN_PREFIXES = [
  '/api',
  '/internal',
  '/monitoring',
  // Next metadata 파일(app/robots.ts·sitemap.ts·manifest.ts·apple-icon·opengraph-image)이다. 검색엔진과 메신저 공유 카드는
  // 로그인하지 않고 받으므로 게이트가 로그인 화면으로 돌리면 robots·공유 그림이 통째로 사라진다(#486).
  '/robots.txt',
  '/sitemap.xml',
  '/manifest.webmanifest',
  '/apple-icon',
  '/opengraph-image'
] as const;

/**
 * 세션 없이 열려야 하는 화면이다. 로그인을 게이트가 막으면 로그인하러 갈 곳이 없어진다.
 * 개인정보처리방침은 크롬 웹 스토어 심사와 설치 전 사용자가 로그인 없이 읽어야 하고(ADR 0079), 이용약관은
 * 가입 전에 읽혀야 한다(#486). 도움말은 로그인이 막힌 사람이 읽는 곳이라 로그인 없이 열린다(ADR 0096). 나머지는 전부 막는다. 열 것을 적는 목록이라 새 업무 route가 기본으로 공개되지 않는다.
 */
const OPEN_SCREEN_PREFIXES = ['/login', '/privacy', '/terms', '/help'] as const;

/**
 * 첫 방문 랜딩(#478)이다. 다른 화면과 달리 접두사가 아니라 정확히 `/` 하나만 연다 — 접두사로 열면 모든 주소가 공개된다.
 * 로그인 여부와 상관없이 누구에게나 랜딩을 보인다(#1269).
 */
const LANDING_PATH = '/';

/**
 * 세션 쿠키가 있는 사람에게 `/`에서 대신 보이는 랜딩이다. 글과 구역은 같고 단추만 `내 홈으로`다. 두 벌 모두 build 때 만든 정적 화면이라 첫
 * HTML부터 단추가 맞고, 화면이 뜬 뒤 단추가 바뀌지 않는다. 브라우저가 고르게 하면 쿠키가 httpOnly라 세션을 한 번 더 물어야 한다.
 * 주소창에는 늘 `/`가 남고, 이 주소를 직접 열면 `/`로 보낸다.
 */
const SIGNED_IN_LANDING_PATH: Route = '/landing-signed-in';

function startsWithSegment(pathname: string, prefix: string): boolean {
  return pathname === prefix || pathname.startsWith(`${prefix}/`);
}

/**
 * 색인 거부는 고지 문서 밖의 화면 표면 전체에 붙인다. 사이트가 검색되는 것과 공고 데이터가 검색되는 것은 다른 일이고,
 * 로그인·설정도 여기 포함된다.
 */
function screenResponse(pathname: string, response: NextResponse): NextResponse {
  if (!INDEXABLE_SCREEN_PATHS.some((path) => path === pathname)) {
    response.headers.set('x-robots-tag', 'noindex, nofollow');
  }
  return response;
}

/**
 * Next는 soft navigation과 prefetch 요청에 `_rsc` cache-buster를 붙인다. 그 값이 복귀 경로에 실리면
 * 로그인을 마친 사용자가 내부 parameter가 남은 주소로 돌아간다. 사용자가 보던 주소만 남긴다.
 */
function screenPath(url: NextRequest['nextUrl']): string {
  const search = new URLSearchParams(url.search);
  search.delete('_rsc');
  const query = search.toString();
  return query ? `${url.pathname}?${query}` : url.pathname;
}

/** 만료된 쿠키만 남은 사람도 `내 홈으로`를 본다. 누르면 업무 화면의 게이트가 로그인 화면으로 보낸다. */
function landingResponse(request: NextRequest): NextResponse {
  if (!hasProviderSessionCookie(request.cookies)) return NextResponse.next();
  const url = request.nextUrl.clone();
  url.pathname = SIGNED_IN_LANDING_PATH;
  return NextResponse.rewrite(url);
}

export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  if (NON_SCREEN_PREFIXES.some((prefix) => startsWithSegment(pathname, prefix))) {
    return NextResponse.next();
  }
  if (pathname === LANDING_PATH) {
    return screenResponse(pathname, landingResponse(request));
  }
  if (pathname === SIGNED_IN_LANDING_PATH) {
    return screenResponse(pathname, NextResponse.redirect(new URL(LANDING_PATH, request.url)));
  }
  const path = screenPath(request.nextUrl);
  if (
    OPEN_SCREEN_PREFIXES.some((prefix) => startsWithSegment(pathname, prefix)) ||
    hasProviderSessionCookie(request.cookies)
  ) {
    // 화면 트리는 자기 URL을 받지 못한다. 미초기화 사용자를 설정으로 보낼 때 보던 화면을 잃지 않도록
    // 요청 경로를 여기서 한 번 실어 준다. 브라우저가 같은 이름을 넣어 보내도 이 대입이 덮어쓴다.
    const headers = new Headers(request.headers);
    headers.set(RETURN_PATH_HEADER, path);
    return screenResponse(pathname, NextResponse.next({ request: { headers } }));
  }
  return screenResponse(
    pathname,
    NextResponse.redirect(new URL(loginRouteWithReturn(path), request.url))
  );
}

export const config = {
  matcher: [
    '/((?!_next|[^?]*\\.(?:html?|css|js(?!on)|jpe?g|webp|png|gif|svg|ttf|woff2?|ico|csv|docx?|xlsx?|zip|webmanifest)).*)',
    '/(api|trpc)(.*)'
  ]
};
