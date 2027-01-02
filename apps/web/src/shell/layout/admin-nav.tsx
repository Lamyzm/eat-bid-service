/**
 * @module 책임: 운영 틀 왼쪽 메뉴의 묶음·항목과 사장님 화면으로 돌아가는 자리를 같은 꼴(아이콘·이름·지금 화면 표시)로 그린다. 지금 화면
 * 판정은 주소를 읽는 이 client leaf만 한다.
 */
'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Suspense } from 'react';

import { cn } from '@/shared/lib/cn';
import { Icons } from '@/shared/ui/icons';

import { useGuardedLink } from './leave-guard';
import { isCurrentNavItem, type NavGroup, type NavItem } from './nav-config';

// 접힌 메뉴에서는 이름을 화면에서만 감추고(sr-only) 읽기 이름으로 남긴다. 초점 테두리는 안쪽에 그린다 — 좁은 메뉴 폭에서 잘리지 않게.
const ITEM =
  'pressable flex h-10 items-center gap-3 rounded-control px-2.5 text-body font-semibold whitespace-nowrap text-ink-2 hover:bg-press hover:text-ink-1 aria-[current=page]:bg-press aria-[current=page]:font-bold aria-[current=page]:text-ink-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset';

interface AdminNavProps {
  readonly groups: readonly NavGroup[];
  readonly collapsed: boolean;
  /** 휴대폰 시트에서 항목을 누르면 시트를 닫는다. */
  readonly onNavigate?: () => void;
}

export function AdminNavLink({
  item,
  collapsed,
  current,
  onNavigate
}: {
  readonly item: NavItem;
  readonly collapsed: boolean;
  readonly current: boolean;
  readonly onNavigate?: () => void;
}) {
  const Icon = item.icon === undefined ? null : Icons[item.icon];
  const holdLeaving = useGuardedLink(item.url);
  return (
    <Link
      href={item.url}
      aria-current={current ? 'page' : undefined}
      title={collapsed ? item.title : undefined}
      onClick={onNavigate}
      onNavigate={holdLeaving}
      className={cn(ITEM, collapsed && 'justify-center px-0')}
    >
      {Icon === null ? null : <Icon aria-hidden className='size-5 shrink-0' />}
      <span className={cn(collapsed && 'sr-only')}>{item.title}</span>
    </Link>
  );
}

function NavGroups({
  groups,
  collapsed,
  onNavigate,
  pathname
}: AdminNavProps & { readonly pathname: string | null }) {
  return (
    <>
      {groups.map((group) => (
        <div key={group.label} className='grid gap-1'>
          <p
            className={cn(
              'px-2.5 pb-1 text-label font-semibold text-ink-3',
              collapsed && 'sr-only'
            )}
          >
            {group.label}
          </p>
          <ul className='grid list-none gap-1'>
            {group.items.map((item) => (
              <li key={item.url}>
                <AdminNavLink
                  item={item}
                  collapsed={collapsed}
                  current={isCurrentNavItem(pathname, item)}
                  onNavigate={onNavigate}
                />
              </li>
            ))}
          </ul>
        </div>
      ))}
    </>
  );
}

function CurrentPathNavGroups(props: AdminNavProps) {
  return <NavGroups {...props} pathname={usePathname()} />;
}

/**
 * 주소를 아직 모르는 동안(static shell)은 지금 화면 표시 없이 같은 메뉴를 그린다 — main-menu의 LinkNav와 같은 까닭(ADR 0028).
 * 랜드마크(`nav`)는 로고·사장님 화면까지 감싸도록 부르는 틀이 둔다.
 */
export function AdminNav(props: AdminNavProps) {
  return (
    <div className='grid content-start gap-5'>
      <Suspense fallback={<NavGroups {...props} pathname={null} />}>
        <CurrentPathNavGroups {...props} />
      </Suspense>
    </div>
  );
}
