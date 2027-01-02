/**
 * @module 책임: 업무 화면 요청이 렌더를 시작하기 전에 provider 세션 쿠키 유무로 로그인 화면 이동을 결정하고,
 * 랜딩과 대시보드 입구 주소를 갈 곳으로 보내며, 고지 문서 밖의 앱 표면 응답에 색인 거부 헤더를 붙인다.
 *
 * 여기서 하는 것은 인가가 아니라 안내다. 권위는 Nest guard이며 그것이 401을 돌려주기 때문에 데이터가
 * 새지 않는다(ADR 0032 §1·§12). 이 자리에서 세션을 서버에 물어보지 않는 이유는 두 가지다. 요청마다
 * 왕복 하나가 붙어 게이트 자체가 부하가 되고, 헤더 조작으로 우회된 전례(CVE-2025-29927)가 있는 지점을
 * 유일한 판정으로 삼으면 진실 원천이 둘이 된다. app 계정 초기화 여부는 쿠키가 답할 수 없으므로
 * `(workspace)/layout.tsx`의 세션 계약 loader가 맡는다.
 */
import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';

import { RETIRED_ANALYSIS_PATH, movedAnalysisPath } from '@/routing/analysis';
import { DASHBOARD_HOME_PATH } from '@/routing/dashboard';
import { FIRM_RECORD_PREFIX } from '@/routing/firm-record';
import { LANDING_PATH, SIGNED_IN_LANDING_PATH } from '@/routing/landing';
import { RETURN_PATH_HEADER, loginRouteWithReturn } from '@/shell/auth/return-path';
import { signInErrorRoute } from '@/shell/auth/sign-in-error';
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
 * 가입 전에 읽혀야 한다(#486). 도움말은 로그인이 막힌 사람과 설치를 돕는 사람이 읽는 곳이라 로그인 없이 열린다(ADR 0096·#1713). 사용 설명서는 처음
 * 쓰는 사람에게 보낸 주소가 열려야 한다(#1633). 투찰 기록은 링크를 받은 사람이 로그인 없이 연다(ADR 0163). 나머지는 전부 막는다. 열 것을 적는 목록이라
 * 새 업무 route가 기본으로 공개되지 않는다.
 */
const OPEN_SCREEN_PREFIXES = [
  '/login',
  '/privacy',
  '/terms',
  '/help',
  '/guide',
  FIRM_RECORD_PREFIX
] as const;

/**
 * 대시보드 입구다(#1269). 첫 주소로 임시 이동한다 — 영구 이동(308)이면 브라우저가 옛 목적지를 기억해 첫 주소가 바뀐 뒤에도 옛 화면을 연다.
 * `next.config`의 redirect는 응답 머리를 모두 버려 색인 거부가 붙지 않으므로 여기서 보낸다.
 */
const DASHBOARD_ENTRY_PREFIX = '/dashboard';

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

export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  if (NON_SCREEN_PREFIXES.some((prefix) => startsWithSegment(pathname, prefix))) {
    return NextResponse.next();
  }
  // 랜딩은 로그인 여부와 상관없이 누구에게나 열린다(#478·#1269). 접두사로 열면 모든 주소가 공개되므로 정확히 `/` 하나만 연다. 쿠키가 있는
  // 사람에게 보일 정적 화면은 이 뒤에 `next.config`의 rewrite가 고른다.
  if (pathname === LANDING_PATH) {
    // 서버가 로그인 실패를 첫 화면으로 돌려보내던 옛 주소(`/?error=`)다. 첫 화면은 이 값을 읽지 않으므로 안내가 있는 로그인 화면으로 옮긴다(#1450).
    const signInError = signInErrorRoute(request.nextUrl.searchParams);
    if (signInError !== null) {
      return screenResponse(pathname, NextResponse.redirect(new URL(signInError, request.url)));
    }
    const response = NextResponse.next();
    // 같은 주소가 쿠키에 따라 두 화면으로 나가는데 Next는 정적 화면에 공유 캐시용 `s-maxage`를 붙인다. 중간 캐시가 로그인한 사람의 화면을
    // 보관했다가 처음 온 사람에게 내지 않게 한다.
    response.headers.set('cache-control', 'private, no-cache');
    return screenResponse(pathname, response);
  }
  if (pathname === SIGNED_IN_LANDING_PATH) {
    return screenResponse(pathname, NextResponse.redirect(new URL(LANDING_PATH, request.url)));
  }
  if (startsWithSegment(pathname, DASHBOARD_ENTRY_PREFIX)) {
    return screenResponse(
      pathname,
      NextResponse.redirect(new URL(DASHBOARD_HOME_PATH, request.url))
    );
  }
  // 영구 이동이라 로그인 전에도 새 자리로 먼저 보낸다 — 로그인 뒤 돌아갈 곳이 새 주소가 된다.
  if (pathname === RETIRED_ANALYSIS_PATH) {
    const moved = movedAnalysisPath(new URL(screenPath(request.nextUrl), request.url).searchParams);
    return screenResponse(pathname, NextResponse.redirect(new URL(moved, request.url), 308));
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
    const response = NextResponse.next({ request: { headers } });
    // 운영자가 링크를 끈 뒤에 중간 캐시나 브라우저에 남은 기록이 대신 열리지 않게 한다.
    if (startsWithSegment(pathname, FIRM_RECORD_PREFIX)) {
      response.headers.set('cache-control', 'private, no-store');
    }
    return screenResponse(pathname, response);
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
