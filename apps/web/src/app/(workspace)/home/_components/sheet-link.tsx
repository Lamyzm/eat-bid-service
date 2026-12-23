/** @module 책임: 전국 칸의 자료 판에서 같은 자료를 더 볼 수 있는 화면으로 가는 글 링크의 모습을 정한다. */
import type { Route } from 'next';
import Link from 'next/link';
import type { ReactNode } from 'react';

import { Icons } from '@/shared/ui/icons';

export function SheetLink({
  href,
  children
}: {
  readonly href: Route;
  readonly children: ReactNode;
}) {
  return (
    <Link
      href={href}
      className='inline-flex items-center gap-0.5 rounded-focus font-semibold text-ink-2 underline-offset-4 hover:underline'
    >
      {children}
      <Icons.chevronRight aria-hidden className='size-4 text-ink-3' />
    </Link>
  );
}
