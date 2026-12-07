/**
 * @module 책임: 위 머리의 메뉴 넷과 내 계정 아래 탭을 같은 꼴(이름·지금 화면 표시·이동 대기)로 그린다. 지금 화면 판정은
 * 주소를 읽는 이 client leaf만 한다.
 */
'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Suspense } from 'react';

import { NavPending } from '@/shared/ui/nav-pending';

import { isCurrentRoute } from '@/routing/current-route';

import type { NavItem } from './nav-config';

// 초점 테두리는 안쪽에 그린다 — 좁은 폭에서 메뉴 줄이 가로로 넘치면 바깥 outline이 잘린다.
// Tailwind의 `aria-current:` 단축은 `[aria-current="true"]`로만 컴파일되어 `page` 값에는 규칙이 없다. 값까지 적는다.
const MENU_LINK =
  'pressable relative block rounded-control px-3.5 py-2.5 text-body font-semibold whitespace-nowrap text-ink-2 hover:bg-press hover:text-ink-1 aria-[current=page]:bg-press aria-[current=page]:font-bold aria-[current=page]:text-ink-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset';

const TAB_LINK =
  'pressable relative block rounded-chip px-2.5 py-1.5 text-label font-semibold whitespace-nowrap text-ink-2 hover:bg-press hover:text-ink-1 aria-[current=page]:bg-line aria-[current=page]:font-bold aria-[current=page]:text-ink-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset';

interface LinkListProps {
  readonly label: string;
  readonly items: readonly NavItem[];
  readonly variant: 'menu' | 'tab';
  readonly className?: string;
}

/** 주소가 아직 없으면(static shell) 지금 화면 표시 없이 같은 목록을 그린다. */
function LinkList({
  label,
  items,
  variant,
  className,
  pathname
}: LinkListProps & { readonly pathname: string | null }) {
  return (
    <nav aria-label={label} className={className}>
      <ul className='flex list-none gap-1'>
        {items.map((item) => (
          <li key={item.url}>
            <Link
              href={item.url}
              aria-current={isCurrentRoute(pathname, item.url) ? 'page' : undefined}
              data-slot={variant === 'menu' ? 'main-menu-item' : 'account-tab'}
              className={variant === 'menu' ? MENU_LINK : TAB_LINK}
            >
              {item.title}
              <NavPending className='absolute top-0.5 right-0.5' />
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}

// usePathname은 dynamic param route의 static shell을 만드는 동안 suspend한다(ADR 0028). 읽기를 이 leaf로 내려 머리 자체는
// prerender하고 지금 화면 표시만 request 시점에 streaming한다.
function CurrentPathLinkList(props: LinkListProps) {
  return <LinkList {...props} pathname={usePathname()} />;
}

export function LinkNav(props: LinkListProps) {
  return (
    <Suspense fallback={<LinkList {...props} pathname={null} />}>
      <CurrentPathLinkList {...props} />
    </Suspense>
  );
}
