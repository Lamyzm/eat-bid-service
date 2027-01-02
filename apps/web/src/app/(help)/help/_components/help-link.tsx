/**
 * @module 책임: 도움말 글로 가는 링크 하나를 그린다. 옛 사용 설명서에 남은 글은 화면 안에서 넘기지 않고 새로 연다 — 주소의 `#`을 브라우저가 읽어야 그 사진으로 간다.
 */
import Link from 'next/link';
import type { ComponentProps } from 'react';

import { isOldGuideRoute, type HelpLinkRoute } from '@/routing/help';

export function HelpLink({
  href,
  children,
  ...props
}: Omit<ComponentProps<'a'>, 'href'> & { readonly href: HelpLinkRoute }) {
  return isOldGuideRoute(href) ? (
    <a href={href} {...props}>
      {children}
    </a>
  ) : (
    <Link href={href} {...props}>
      {children}
    </Link>
  );
}
