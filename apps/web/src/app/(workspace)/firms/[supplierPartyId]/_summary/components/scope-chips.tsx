/**
 * @module 책임: 업체 상세의 보는 범위 칩 줄(기간·묶음) — 주소를 바꾸는 링크와 `aria-current` — 을 공용 작은 탭과 같은 꼴로 그린다.
 *
 * 공용 `LinkTabs`를 쓰지 않는 까닭: 그 부품은 값 없는 화면 주소(`Route`)만 받는데 이 칩은 업체 id와 범위 query가 붙은 builder 주소다.
 */
import Link from 'next/link';

import type { FirmRoute } from '@/routing/firm';
import { cn } from '@/shared/lib/cn';

export function ScopeChips({
  label,
  items,
  className
}: {
  readonly label: string;
  readonly items: readonly {
    readonly key: string;
    readonly label: string;
    readonly href: FirmRoute;
    readonly current: boolean;
  }[];
  readonly className?: string;
}) {
  return (
    <nav aria-label={label} className={cn('-m-1 flex gap-1 overflow-x-auto p-1', className)}>
      {items.map((item) => (
        <Link
          key={item.key}
          href={item.href}
          scroll={false}
          aria-current={item.current ? 'page' : undefined}
          className='inline-flex h-chip shrink-0 items-center rounded-chip px-chip text-table font-semibold whitespace-nowrap text-ink-3 outline-none hover:text-ink-1 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand aria-[current=page]:bg-press aria-[current=page]:text-ink-1'
        >
          {item.label}
        </Link>
      ))}
    </nav>
  );
}
