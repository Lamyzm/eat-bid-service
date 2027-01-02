/** @module 책임: 글 왼쪽에 함께 볼 글의 제목을 세우고 지금 글에 표시를 단다(#1713). 무엇을 세울지는 `siblingsOf`가 정한다. */
import Link from 'next/link';

import type { HelpArticleSlug } from '@/routing/help';

import { siblingsOf } from '../_utils/help-shelves';
import { HelpLink } from './help-link';

export function HelpSiblings({ slug }: { readonly slug: HelpArticleSlug }) {
  const { name, items, more } = siblingsOf(slug);
  return (
    <nav aria-label={`${name} 글`} data-slot='help-siblings'>
      <b>{name}</b>
      <ul>
        {items.map((item) => (
          <li key={item.href}>
            <HelpLink href={item.href} aria-current={item.slug === slug ? 'page' : undefined}>
              {item.title}
            </HelpLink>
          </li>
        ))}
        {more === null ? null : (
          <li>
            <Link href={more}>문제 해결 글 모두 보기</Link>
          </li>
        )}
      </ul>
    </nav>
  );
}
