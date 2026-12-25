/**
 * @module 책임: 결과의 주소 탭 줄(`내 공고`·`내 지역 최근 30일 낙찰`)에서 지금 주소의 탭을 `aria-current`로 표시한다. 탭은 다른 자료를 읽는 주소
 * 조각이라 패널 전환 탭이 아니라 링크다(04-results §4.1).
 */
'use client';

import { usePathname } from 'next/navigation';

import { LinkTabs } from '@/shared/ui/link-tabs';
import { isCurrentNavItem, resultsTabs } from '@/shell/layout/nav-config';

/** 탭 이름·주소는 메뉴 묶음 정의(`resultsTabs`) 하나에서 읽는다 — 머리 찾기 판의 `결과` 묶음과 어긋나지 않게 한다(#1019). */
export function ResultsTabs() {
  const pathname = usePathname();
  return (
    <LinkTabs
      label='결과 보기'
      items={resultsTabs.map((tab) => ({
        href: tab.url,
        label: tab.title,
        current: isCurrentNavItem(pathname, tab)
      }))}
    />
  );
}
