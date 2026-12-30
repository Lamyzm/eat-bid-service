/** @module 책임: 방침 화면의 글 링크 모습을 정한다. 안내·이전 방침·현재 방침 링크가 같은 누를 높이와 초점 테두리를 쓴다. */
import type { Route } from 'next';
import Link from 'next/link';
import type { ReactNode } from 'react';

export function PolicyLink<Path extends string>({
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
      className='-my-1.5 inline-flex min-h-8 items-center rounded-focus text-brand-strong underline underline-offset-4 hover:decoration-2 focus-visible:outline-2 focus-visible:outline-brand focus-visible:outline-solid'
    >
      {children}
    </Link>
  );
}
