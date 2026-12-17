/**
 * @module 책임: 지금 주소가 어떤 화면에 속하는지의 판정과 내 계정 화면 주소 목록을 소유한다. 위 머리 메뉴(shell)와 계정 자리
 * (capability)가 같은 판정을 써야 둘의 "지금 화면" 표시가 갈리지 않는다.
 */
import type { Route } from 'next';

/** 내 계정 아래 탭이 가리키는 주소들이다. 탭 이름과 순서는 shell의 nav-config가 소유한다. */
export const accountRoutes: readonly Route[] = ['/account'];

/**
 * 지금 주소가 그 화면인지 판정한다. 같은 주소이거나 그 아래 주소(`/work/…`)이면 그 화면이다.
 * `/today`와 `/todayx`처럼 앞만 같은 주소는 다른 화면이다. 주소를 아직 모르면(static shell) 어느 화면도 아니다.
 */
export function isCurrentRoute(pathname: string | null, url: Route): boolean {
  if (pathname === null) return false;
  return pathname === url || pathname.startsWith(`${url}/`);
}
