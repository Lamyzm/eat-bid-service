/**
 * @module 책임: 주소를 바꾸는 탭 줄(`<nav>` + 링크 + `aria-current`)의 두 크기(큰 탭 36·작은 탭 28)와 제목 옆에 서는 붙은 단추 꼴을 그린다. 같은 화면 패널 전환은 `tabs.tsx`가 맡는다.
 */
import type { Route } from 'next';
import Link from 'next/link';
import type { ReactNode } from 'react';

import { cn } from '@/shared/lib/cn';

export interface LinkTabItem {
  readonly href: Route;
  readonly label: string;
  /** 이름 옆에 쓰는 건수다(`전화할 곳 6`의 `6`). 읽는 동안에도 자리를 잡은 글을 넘겨 탭이 밀리지 않게 한다. */
  readonly count?: ReactNode;
  readonly current: boolean;
}

// 주소 탭이 Base UI Tabs가 아닌 까닭: Tabs는 `role=tablist`로 같은 자리 패널을 바꾸는 부품이라 뒤로 가기·새 탭 열기가 맞지 않는다.
// 고른 탭은 회색 알약(`bg-press`)이고, 뜻은 색이 아니라 `aria-current="page"`가 낭독기에 말한다.
const PILL = 'font-semibold text-ink-3 aria-[current=page]:bg-press';
const SIZE = {
  md: { nav: 'gap-1', tab: `h-nav rounded-nav px-nav text-label ${PILL}` },
  sm: { nav: 'gap-1', tab: `h-chip rounded-chip px-chip text-table ${PILL}` },
  // 화면 제목과 나란히 서는 붙은 단추(44)다. 모양은 `Segments`의 `lg`와 같고, 이쪽은 주소를 바꾼다.
  title: {
    nav: '',
    tab: 'h-9 gap-1.5 rounded-nav px-3.25 text-control font-bold text-ink-2 aria-[current=page]:bg-panel aria-[current=page]:shadow-panel max-sm:px-2.5'
  }
} as const;

export function LinkTabs({
  items,
  label,
  size = 'md',
  className
}: {
  readonly items: readonly LinkTabItem[];
  /** 탭 줄 이름(`결과 보기`)이다. 한 화면에 nav가 여럿이라 낭독기가 서로 가를 이름이 있어야 한다. */
  readonly label: string;
  readonly size?: keyof typeof SIZE;
  readonly className?: string;
}) {
  return (
    // 가로 스크롤 틀은 세로 넘침도 자른다. 안쪽 여백 4로 초점 고리(두께 2·간격 2) 자리를 두고 같은 만큼 바깥 여백을 당겨 배치는 그대로 둔다.
    <nav
      aria-label={label}
      className={cn(
        'flex overflow-x-auto p-1',
        size === 'title' ? 'shrink-0 rounded-control bg-press' : '-m-1',
        SIZE[size].nav,
        className
      )}
    >
      {items.map((item) => (
        <Link
          key={item.href}
          href={item.href}
          aria-current={item.current ? 'page' : undefined}
          className={cn(
            'inline-flex shrink-0 items-center whitespace-nowrap outline-none hover:text-ink-1 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-solid focus-visible:outline-brand aria-[current=page]:text-ink-1',
            SIZE[size].tab
          )}
        >
          {item.label}
          {item.count}
        </Link>
      ))}
    </nav>
  );
}
