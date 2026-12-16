/**
 * @module 책임: 결과의 주소 탭 줄(`내 공고`·`내 지역 다른 공고`)에서 지금 주소의 탭을 `aria-current`로 표시한다. 탭은 다른 자료를 읽는 주소
 * 조각이라 패널 전환 탭이 아니라 링크다(04-results §4.1).
 */
'use client';

import { usePathname } from 'next/navigation';

import { LinkTabs } from '@/shared/ui/link-tabs';

export function ResultsTabs() {
  const pathname = usePathname();
  const others = pathname.startsWith('/results/others');
  return (
    <LinkTabs
      label='결과 보기'
      items={[
        { href: '/results', label: '내 공고', current: !others },
        { href: '/results/others', label: '내 지역 다른 공고', current: others }
      ]}
    />
  );
}
