/** @module 책임: 자료 판에서 이어 볼 화면으로 가는 글 링크의 모습을 정한다. */
import type { Route } from 'next';
import Link from 'next/link';
import type { ReactNode } from 'react';

import { Icons } from '@/shared/ui/icons';

export function SheetLink<Path extends string>({
  href,
  children
}: {
  readonly href: Route<Path>;
  readonly children: ReactNode;
}) {
  return (
    <Link
      href={href}
      // 글줄 사이는 그대로 두고 누를 높이만 32px로 넓힌다(screen-system §11).
      className='-mx-1 -my-1.5 inline-flex min-h-8 items-center gap-0.5 rounded-focus px-1 font-semibold text-ink-2 underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-brand focus-visible:outline-solid'
    >
      {children}
      <Icons.chevronRight aria-hidden className='size-4 text-ink-3' />
    </Link>
  );
}
