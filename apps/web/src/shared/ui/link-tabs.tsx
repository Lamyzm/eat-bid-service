/**
 * @module 책임: 주소를 바꾸는 탭 줄(`<nav>` + 링크 + `aria-current`)의 두 크기(큰 탭 36·작은 탭 28)를 그린다. 같은 화면 패널 전환은 `tabs.tsx`가 맡는다.
 */
import type { Route } from 'next';
import Link from 'next/link';

import { cn } from '@/shared/lib/cn';

export interface LinkTabItem {
  readonly href: Route;
  readonly label: string;
  readonly current: boolean;
}

// 주소 탭이 Base UI Tabs가 아닌 까닭: Tabs는 `role=tablist`로 같은 자리 패널을 바꾸는 부품이라 뒤로 가기·새 탭 열기가 맞지 않는다.
// 고른 탭은 회색 알약(`bg-press`)이고, 뜻은 색이 아니라 `aria-current="page"`가 낭독기에 말한다.
const SIZE = {
  md: 'h-nav rounded-nav px-nav text-label',
  sm: 'h-chip rounded-chip px-chip text-table'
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
    <nav aria-label={label} className={cn('-m-1 flex gap-1 overflow-x-auto p-1', className)}>
      {items.map((item) => (
        <Link
          key={item.href}
          href={item.href}
          aria-current={item.current ? 'page' : undefined}
          className={cn(
            'inline-flex shrink-0 items-center font-semibold whitespace-nowrap text-ink-3 outline-none hover:text-ink-1 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand aria-[current=page]:bg-press aria-[current=page]:text-ink-1',
            SIZE[size]
          )}
        >
          {item.label}
        </Link>
      ))}
    </nav>
  );
}
