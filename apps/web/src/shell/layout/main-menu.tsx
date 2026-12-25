/**
 * @module 책임: 위 머리의 메뉴와 내 계정 아래 탭을 같은 꼴(이름·지금 화면 표시)로 그린다. 지금 화면 판정은
 * 주소를 읽는 이 client leaf만 한다.
 */
'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Suspense } from 'react';

import { isCurrentNavItem, type NavItem } from './nav-config';

// 초점 테두리는 안쪽에 그린다 — 좁은 폭에서 메뉴 줄이 가로로 넘치면 바깥 outline이 잘린다.
// Tailwind의 `aria-current:` 단축은 `[aria-current="true"]`로만 컴파일되어 `page` 값에는 규칙이 없다. 값까지 적는다.
// 위 메뉴 한 칸은 부품판 값(높이 36·반경 9·14px 600)이다. 고른 칸은 회색 바탕에 글자를 진하고 굵게(700) 한다(PDR-0035 시안) — 파랑은
// 값·링크 몫이라 메뉴에 쓰지 않는다. 맨 위에서 투명한 머리는 바탕 위에 서서 회색 바탕만으로는 고른 칸이 옅게 보이므로 굵기가 색 말고도
// 고른 칸을 말한다. 굵은 글자 폭은 보이지 않는 굵은 사본(`after:` 높이 0)이 미리 차지해, 고른 칸이 바뀌어도 메뉴 폭이 흔들리지 않는다.
// 글자는 유리 머리 아래로 진한 판이 지나가도 읽히게 글자 2(시안 `--ink2`)다.
// 켜진 칸도 가리키면 바탕이 한 단 진해진다 — 누를 수 있다는 표시다.
const MENU_LINK =
  'pressable inline-flex h-nav flex-col items-center justify-center rounded-nav px-nav text-label font-semibold whitespace-nowrap text-ink-2 after:invisible after:h-0 after:overflow-hidden after:font-bold after:content-[attr(data-label)] hover:bg-press hover:text-ink-1 aria-[current=page]:bg-press aria-[current=page]:font-bold aria-[current=page]:hover:bg-line aria-[current=page]:text-ink-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset';

const TAB_LINK =
  'pressable block rounded-chip px-2.5 py-1.5 text-label font-semibold whitespace-nowrap text-ink-2 hover:bg-press hover:text-ink-1 aria-[current=page]:bg-line aria-[current=page]:font-bold aria-[current=page]:text-ink-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset';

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
              aria-current={isCurrentNavItem(pathname, item) ? 'page' : undefined}
              data-slot={variant === 'menu' ? 'main-menu-item' : 'account-tab'}
              data-label={variant === 'menu' ? item.title : undefined}
              className={variant === 'menu' ? MENU_LINK : TAB_LINK}
            >
              {item.title}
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
