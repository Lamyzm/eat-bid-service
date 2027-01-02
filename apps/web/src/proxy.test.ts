import { describe, expect, it } from 'bun:test';
import { NextRequest } from 'next/server';

import { proxy } from './proxy';
import { DASHBOARD_HOME_PATH } from '@/routing/dashboard';
import { RETURN_PATH_HEADER } from '@/shell/auth/return-path';
import { SESSION_TOKEN_COOKIE_NAME } from '@/shell/auth/session-cookie';

const ORIGIN = 'https://eatbid.example';

function requestFor(path: string, options: { readonly signedIn?: boolean } = {}): NextRequest {
  const request = new NextRequest(new URL(path, ORIGIN));
  if (options.signedIn) request.cookies.set(SESSION_TOKEN_COOKIE_NAME, 'signed-token');
  return request;
}

function redirectTarget(path: string, options?: { readonly signedIn?: boolean }): string | null {
  const response = proxy(requestFor(path, options));
  const location = response.headers.get('location');
  return location === null
    ? null
    : new URL(location, ORIGIN).pathname + new URL(location, ORIGIN).search;
}

describe('로그인 게이트 proxy', () => {
  it('미로그인 업무 화면 요청을 보던 경로와 함께 로그인으로 보낸다', () => {
    expect(redirectTarget('/today?region=41')).toBe('/login?next=%2Ftoday%3Fregion%3D41');
    expect(redirectTarget('/auctions/9007199254740993')).toBe(
      '/login?next=%2Fauctions%2F9007199254740993'
    );
  });

  it('soft navigation의 내부 cache-buster는 복귀 경로에 싣지 않는다', () => {
    expect(redirectTarget('/today?region=41&_rsc=abc123')).toBe(
      '/login?next=%2Ftoday%3Fregion%3D41'
    );
    expect(redirectTarget('/today?_rsc=abc123')).toBe('/login?next=%2Ftoday');
  });

  it('첫 화면에 옛 로그인 실패 주소로 들어오면 안내가 있는 로그인 화면으로 옮긴다', () => {
    expect(redirectTarget('/?error=invalid_code')).toBe('/login?error=invalid_code');
    expect(redirectTarget('/')).toBeNull();
    expect(redirectTarget('/?utm_source=search')).toBeNull();
  });

  it('목록에 없는 새 화면도 기본이 로그인이다', () => {
    // 열 것을 적는 목록이므로 화면이 늘어도 공개가 기본값이 되지 않는다.
    expect(redirectTarget('/reports/2026-09')).toBe('/login?next=%2Freports%2F2026-09');
  });

  it('로그인 화면은 세션 없이 열리고 내 계정은 로그인으로 돌린다', () => {
    expect(redirectTarget('/login')).toBeNull();
    expect(redirectTarget('/account')).toBe('/login?next=%2Faccount');
  });

  it('개인정보처리방침·이용약관·도움말은 세션 없이 열리고 검색에 나오도록 색인 거부를 붙이지 않는다', () => {
    for (const path of ['/privacy', '/terms', '/help', '/help/trouble', '/help/install']) {
      expect([path, redirectTarget(path)]).toEqual([path, null]);
      expect([path, proxy(requestFor(path)).headers.get('x-robots-tag')]).toEqual([path, null]);
    }
  });

  it('투찰 기록 링크는 세션 없이 열리고 검색에도 캐시에도 남지 않는다', () => {
    const path = '/r/abcdefghijkmnpqrstuvwxyz23';
    for (const signedIn of [true, false]) {
      const response = proxy(requestFor(path, { signedIn }));
      expect(redirectTarget(path, { signedIn })).toBeNull();
      expect(response.headers.get('x-robots-tag')).toBe('noindex, nofollow');
      expect(response.headers.get('cache-control')).toBe('private, no-store');
    }
    expect(redirectTarget('/reports')).toBe('/login?next=%2Freports');
  });

  it('시행일로 고른 방침은 세션 없이 열리고 검색에는 나오지 않는다', () => {
    const response = proxy(requestFor('/privacy/2026-12-10'));
    expect(redirectTarget('/privacy/2026-12-10')).toBeNull();
    expect(response.headers.get('x-robots-tag')).toBe('noindex, nofollow');
  });

  it('robots·sitemap·manifest·공유 그림은 로그인 없이 받는다', () => {
    for (const path of [
      '/robots.txt',
      '/sitemap.xml',
      '/manifest.webmanifest',
      '/apple-icon',
      '/opengraph-image'
    ]) {
      expect([path, redirectTarget(path)]).toEqual([path, null]);
    }
  });

  it('첫 방문 랜딩은 세션 없이 열리고 검색에 나오도록 색인 거부를 붙이지 않는다', () => {
    expect(redirectTarget('/')).toBeNull();
    expect(proxy(requestFor('/')).headers.get('x-robots-tag')).toBeNull();
  });

  it('세션 쿠키가 있어도 루트를 다른 주소로 보내지 않고 색인 거부도 붙이지 않는다', () => {
    expect(redirectTarget('/?utm_source=naver', { signedIn: true })).toBeNull();
    expect(proxy(requestFor('/', { signedIn: true })).headers.get('x-robots-tag')).toBeNull();
  });

  it('같은 주소에 화면이 둘이므로 루트 응답을 공유 캐시가 보관하지 못하게 한다', () => {
    for (const signedIn of [true, false]) {
      expect(proxy(requestFor('/', { signedIn })).headers.get('cache-control')).toBe(
        'private, no-cache'
      );
    }
  });

  it('대시보드 입구와 그 아래 주소는 첫 주소로 임시 이동하고 색인 거부를 붙인다', () => {
    for (const path of ['/dashboard', '/dashboard/overview', '/dashboard?tab=1']) {
      for (const signedIn of [true, false]) {
        const response = proxy(requestFor(path, { signedIn }));
        // 308이면 브라우저가 옛 목적지를 기억한다. 첫 주소가 바뀔 예정이라 307이어야 한다.
        expect([path, response.status]).toEqual([path, 307]);
        expect([path, redirectTarget(path, { signedIn })]).toEqual([path, DASHBOARD_HOME_PATH]);
        expect([path, response.headers.get('x-robots-tag')]).toEqual([path, 'noindex, nofollow']);
      }
    }
    expect(redirectTarget('/dashboards')).toBe('/login?next=%2Fdashboards');
  });

  it('안에서만 쓰는 랜딩 주소를 직접 열면 루트로 보내고 색인 거부를 붙인다', () => {
    for (const signedIn of [true, false]) {
      expect(redirectTarget('/landing-signed-in', { signedIn })).toBe('/');
      expect(
        proxy(requestFor('/landing-signed-in', { signedIn })).headers.get('x-robots-tag')
      ).toBe('noindex, nofollow');
    }
  });

  it('세션 쿠키가 있으면 업무 화면을 그대로 통과시킨다', () => {
    expect(redirectTarget('/today', { signedIn: true })).toBeNull();
  });

  it('Nest ingress와 캐시 무효화 handler, Sentry tunnel은 게이트가 만지지 않는다', () => {
    for (const path of [
      '/api/v1/auctions',
      '/api/auth/get-session',
      '/internal/cache/revalidate',
      '/monitoring'
    ]) {
      expect([path, redirectTarget(path)]).toEqual([path, null]);
    }
  });

  it('통과시킨 화면 요청에는 요청 경로를 실어 화면 트리가 복귀 경로를 잃지 않게 한다', () => {
    const response = proxy(requestFor('/today?region=41', { signedIn: true }));
    expect(response.headers.get('x-middleware-override-headers')).toContain(RETURN_PATH_HEADER);
  });

  it('브라우저가 넣은 복귀 경로 헤더를 요청 경로로 덮어쓴다', () => {
    const request = requestFor('/today', { signedIn: true });
    request.headers.set(RETURN_PATH_HEADER, 'https://attacker.example/steal');
    expect(proxy(request).headers.get(`x-middleware-request-${RETURN_PATH_HEADER}`)).toBe('/today');
  });

  it('화면 표면 응답에는 색인 거부를 붙이고 Nest ingress에는 붙이지 않는다', () => {
    expect(proxy(requestFor('/today', { signedIn: true })).headers.get('x-robots-tag')).toBe(
      'noindex, nofollow'
    );
    expect(proxy(requestFor('/today')).headers.get('x-robots-tag')).toBe('noindex, nofollow');
    expect(proxy(requestFor('/login')).headers.get('x-robots-tag')).toBe('noindex, nofollow');
    expect(proxy(requestFor('/api/v1/auctions')).headers.get('x-robots-tag')).toBeNull();
  });
});
