/** @module 책임: 화면에 뜬 글과 그 글이 뜨는 자리를 한 행으로 그린다. 첫 화면, 글 끝, 문제 해결 화면이 같은 행을 쓴다. */
import Link from 'next/link';

import type { HelpArticleRoute } from '@/routing/help';

import './help-rows.css';

export interface HelpRow {
  readonly title: string;
  readonly note: string;
  readonly href: HelpArticleRoute;
}

export function HelpRows({ rows }: { readonly rows: readonly HelpRow[] }) {
  return (
    <ul data-slot='help-rows'>
      {rows.map(({ title, note, href }) => (
        <li key={href}>
          <Link href={href}>
            <b>{title}</b>
            <span>{note}</span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
