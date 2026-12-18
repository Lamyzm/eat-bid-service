/**
 * @module 책임: 내 계정 화면들 위에 서는 주소 탭 줄(사업장 · 지난 리포트 · 연락·알림)에서 지금 주소의 탭을 `aria-current`로 표시한다. 탭
 * 목록과 순서는 nav-config가 소유하고, 결과·심화 분석과 같은 주소 탭 부품을 쓴다(10-next-batch §10.2).
 */
'use client';

import { usePathname } from 'next/navigation';

import { LinkTabs } from '@/shared/ui/link-tabs';

import { accountTabs, isCurrentNavItem } from './nav-config';

export function AccountTabs() {
  const pathname = usePathname();
  return (
    <LinkTabs
      label='내 계정'
      items={accountTabs.map((tab) => ({
        href: tab.url,
        label: tab.title,
        current: isCurrentNavItem(pathname, tab)
      }))}
    />
  );
}
