/** @module 책임: 글 왼쪽에 같은 묶음의 글 제목을 세운다(#1713). 문제 해결은 글이 많아 지금 글과 같은 갈래만 보이고, 나머지는 모아 둔 화면으로 잇는다. */
import Link from 'next/link';

import { HELP_TROUBLE_PATH } from '@/routing/help';

import { shelfOf, TROUBLE_SHELF } from '../_utils/help-shelves';
import { HELP_SIGN_GROUPS } from '../_utils/help-signs';
import { HelpLink } from './help-link';

export function HelpSiblings({ slug }: { readonly slug: string }) {
  const shelf = shelfOf(slug);
  const trouble = shelf === TROUBLE_SHELF;
  const group = trouble
    ? HELP_SIGN_GROUPS.find(({ signs }) => signs.some((sign) => sign.slug === slug))
    : undefined;
  const items =
    group === undefined
      ? shelf.items
      : shelf.items.filter((item) => group.signs.some((sign) => sign.slug === item.slug));
  const name = group?.title ?? shelf.name;
  return (
    <nav aria-label={`${name} 글`} data-slot='help-siblings'>
      <b>{name}</b>
      <ul>
        {items.map((item) => (
          <li key={item.href}>
            <HelpLink
              href={item.href}
              old={item.slug === null}
              aria-current={item.slug === slug ? 'page' : undefined}
            >
              {item.title}
            </HelpLink>
          </li>
        ))}
        {trouble ? (
          <li>
            <Link href={HELP_TROUBLE_PATH}>문제 해결 글 모두 보기</Link>
          </li>
        ) : null}
      </ul>
    </nav>
  );
}
